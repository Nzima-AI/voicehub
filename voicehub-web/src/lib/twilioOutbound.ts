import twilio from 'twilio';

const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

/**
 * Places one outbound call via Twilio's REST API. `answerUrl` points at the
 * voicehub-runtime's /voice/outbound-answer TwiML endpoint (NOT this app —
 * the control plane never touches call audio, same rule as inbound). The
 * campaign lead id rides along as a query param on both the answer URL and
 * the status callback URL so the runtime and this app's webhooks can tell
 * which lead a given call/status update belongs to.
 */
export async function placeOutboundCall({
  toNumber,
  fromNumber,
  campaignLeadId,
  agentId,
}: {
  toNumber: string;
  fromNumber: string;
  campaignLeadId: string;
  agentId: string;
}) {
  const runtimeBase = process.env.RUNTIME_PUBLIC_URL; // e.g. https://voicehub-runtime.fly.dev
  if (!runtimeBase) throw new Error('RUNTIME_PUBLIC_URL is not configured — cannot place outbound calls.');

  const params = new URLSearchParams({ campaign_lead_id: campaignLeadId, agent_id: agentId });

  const call = await client.calls.create({
    to: toNumber,
    from: fromNumber,
    url: `${runtimeBase}/voice/outbound-answer?${params.toString()}`,
    statusCallback: `${runtimeBase}/voice/status?${params.toString()}`,
    statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
  });

  return call.sid;
}
