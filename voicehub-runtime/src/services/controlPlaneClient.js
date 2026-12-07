const crypto = require('crypto');
const fetch = require('node-fetch');
const config = require('../config');
const logger = require('../lib/logger');
const metrics = require('../lib/metrics');
const deadLetterQueue = require('../lib/deadLetterQueue');

/**
 * The Runtime never reads/writes tenant data directly — the VoiceHub
 * control plane (a Next.js app on Vercel, src/app/api/voicehub/v1/* there)
 * is the single source of truth. Every request is HMAC-signed with the
 * shared CONTROL_PLANE_API_SECRET so it can verify a request actually came
 * from this Runtime.
 */
function sign(payload) {
  const hmac = crypto.createHmac('sha256', config.controlPlane.apiSecret);
  hmac.update(payload);
  return hmac.digest('hex');
}

async function controlPlaneRequest(path, { method = 'GET', body } = {}) {
  const url = `${config.controlPlane.apiBase}${path}`;
  // POSTs sign the JSON body; GETs have no body, so they sign the query
  // string instead (exactly as sent, without the leading "?") — the control
  // plane verifies the same bytes. See voicehub-web's src/lib/hmac.ts.
  const payload = method === 'GET' ? (path.split('?')[1] ?? '') : JSON.stringify(body ?? {});
  const signature = sign(payload);

  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-VoiceHub-Signature': signature,
    },
    body: method === 'GET' ? undefined : payload,
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Control plane ${method} ${path} failed: ${res.status} ${text}`);
  }
  return res.json();
}

/**
 * Resolve which tenant/agent owns a dialled number. Cached in memory for a
 * short window since this is called on every incoming call's hot path.
 * `direction` matters here — it's the same business number for both an
 * inbound call and an outbound campaign call, but only inbound should ever
 * get the after-hours greeting substitution (see resolve/route.ts on the
 * control plane) — an outbound campaign call happening outside business
 * hours obviously shouldn't tell the lead "we're closed", the business is
 * the one calling.
 */
const agentConfigCache = new Map(); // "phoneNumber:direction:lead" -> { config, expiresAt }
const AGENT_CACHE_TTL_MS = 30_000;

async function getAgentConfigForNumber(twilioNumber, direction = 'inbound', campaignLeadId = null) {
  // an outbound campaign call is personalised to its lead, so each lead is its own entry
  const cacheKey = `${twilioNumber}:${direction}:${campaignLeadId || ''}`;
  const cached = agentConfigCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.config;

  const lead = campaignLeadId ? `&campaign_lead_id=${encodeURIComponent(campaignLeadId)}` : '';
  const agentConfig = await controlPlaneRequest(
    `/agents/resolve?number=${encodeURIComponent(twilioNumber)}&direction=${encodeURIComponent(direction)}${lead}`
  );
  agentConfigCache.set(cacheKey, { config: agentConfig, expiresAt: Date.now() + AGENT_CACHE_TTL_MS });
  return agentConfig;
  // Expected shape:
  // {
  //   account_id, agent_id, agent_name, system_prompt, first_message,
  //   llm: { provider, model, temperature },
  //   tts: { provider, voice_id },
  //   knowledge_base_id, tools: [...], escalation: { sip_uri, trigger_phrases },
  //   channels: ['voice','whatsapp','webchat']
  // }
}

const RETRY_DELAYS_MS = [300, 1000, 3000]; // 4 attempts total

/**
 * Posts a call lifecycle/billing event to the control plane with retries.
 * Returns the parsed response body (needed for `tool_call` events, whose
 * response IS the tool's return value fed back into the LLM) or null if
 * every attempt failed.
 *
 * On an ephemeral filesystem there's no durable local queue to fall
 * back to without adding a persistent disk or an external store (Redis, a
 * dedicated ingest table) — this narrows the gap with retries + backoff and
 * a loud, structured dead-letter log (the full event JSON, so it's at least
 * recoverable by grepping the service logs) rather than closing it completely.
 * True durability needs one of those two additions.
 */
async function postCallEvent(event) {
  let lastErr;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      const result = await controlPlaneRequest('/calls/events', { method: 'POST', body: event });
      if (attempt > 0) metrics.incCounter('voicehub_control_plane_retry_success_total', { event_type: event?.type });
      return result;
    } catch (err) {
      lastErr = err;
      if (attempt < RETRY_DELAYS_MS.length) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
      }
    }
  }

  metrics.incCounter('voicehub_control_plane_post_failed_total', { event_type: event?.type });
  logger.error(
    { err: lastErr, event },
    'DEAD LETTER — control plane rejected this event after all retries. Queuing for later replay.'
  );
  deadLetterQueue.appendDeadLetter(event, lastErr);
  return null;
}

/**
 * Single attempt, no retry loop — used by the dead-letter sweep (see
 * index.js), which already represents a retry of something postCallEvent
 * gave up on. Retrying THAT with its own 4-attempt loop would just be
 * retries stacked on retries for no benefit.
 */
async function postCallEventOnce(event) {
  return controlPlaneRequest('/calls/events', { method: 'POST', body: event });
}

function previewTool(body) {
  return controlPlaneRequest('/preview/tools', { method: 'POST', body });
}

module.exports = { getAgentConfigForNumber, postCallEvent, postCallEventOnce, previewTool };
