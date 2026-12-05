import { NextRequest, NextResponse } from 'next/server';
import { isOpenNow } from '@/lib/businessHours';
import { languageInstruction } from '@/lib/languages';
import { db } from '@/lib/db';
import { outOfCredit } from '@/lib/credit';
import { activeInboundCampaign, campaignPrompt, fillTemplate, leadVars } from '@/lib/campaigns';
import { verifyRuntimeSignature } from '@/lib/hmac';
import { toOpenAiFunctionDefs, getSearchKnowledgeBaseToolDef, getReportKnowledgeGapToolDef } from '@/lib/toolSchema';
import { AgentToolConfig } from '@/types/tool';

/**
 * GET /api/voicehub/v1/agents/resolve?number=+27871234567
 *
 * Called by voicehub-runtime on every incoming call's hot path (it caches
 * the result for 30s, see the runtime's controlPlaneClient.js). The response
 * carries the agent's system prompt and knowledge-base content, so it's
 * HMAC-verified like calls/events — the runtime signs the raw query string.
 */
export async function GET(req: NextRequest) {
  const rawQuery = req.nextUrl.search.replace(/^\?/, '');
  if (!verifyRuntimeSignature(rawQuery, req.headers.get('x-voicehub-signature'))) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 403 });
  }

  const number = req.nextUrl.searchParams.get('number');
  const direction = req.nextUrl.searchParams.get('direction') ?? 'inbound';
  if (!number) {
    return NextResponse.json({ error: 'Missing "number" query param' }, { status: 400 });
  }

  const phoneNumber = await db.phoneNumber.findUnique({
    where: { e164: number },
    include: {
      agent: { include: { knowledgeBase: true } },
    },
  });

  if (!phoneNumber?.agent || !phoneNumber.agent.isActive) {
    return NextResponse.json({ error: 'No active agent for this number' }, { status: 404 });
  }

  // a pay-as-you-go workspace with no credit left doesn't take new calls until it tops up
  if (await outOfCredit(phoneNumber.accountId)) {
    return NextResponse.json({ error: 'Out of call credit' }, { status: 402 });
  }

  // A campaign can take over the call: an outbound one for the lead being
  // called (personalised to them), or an inbound promotion running on this number.
  const leadId = req.nextUrl.searchParams.get('campaign_lead_id');
  const lead = leadId && direction === 'outbound'
    ? await db.campaignLead.findFirst({ where: { id: leadId, campaign: { accountId: phoneNumber.accountId } }, include: { campaign: true } })
    : null;
  const campaign = lead?.campaign ?? (direction === 'inbound' ? await activeInboundCampaign(phoneNumber.id) : null);
  const vars = leadVars(lead);
  const campaignAgent = campaign && campaign.agentId !== phoneNumber.agent.id
    ? await db.agent.findFirst({ where: { id: campaign.agentId, accountId: phoneNumber.accountId, isActive: true }, include: { knowledgeBase: true } })
    : null;
  const agent = campaignAgent ?? phoneNumber.agent;

  // The LLM only ever sees the OpenAI-shaped function defs — handler
  // routing info (webhook URLs, static responses, builtin names) stays
  // server-side and is looked up again in calls/events when a tool call
  // actually needs executing. See src/lib/toolSchema.ts.
  const storedTools = (agent.tools as unknown as AgentToolConfig[]) ?? [];
  const tools = toOpenAiFunctionDefs(storedTools);

  // This is the actual fix for "voice can't refresh context mid-call": the
  // system prompt is still fixed once at call start (below), but a tool
  // call works mid-call exactly like any other tool already does — so the
  // agent can pull specific info on demand instead of only ever having
  // whatever fit in the initial hard-capped context.
  if (agent.knowledgeBaseId) tools.push(getSearchKnowledgeBaseToolDef());
  tools.push(getReportKnowledgeGapToolDef());

  // Only ever swap the greeting for INBOUND calls. An outbound campaign
  // call happening outside business hours is still the business calling
  // the lead — telling them "we're closed" would be nonsensical there, so
  // this deliberately never runs for direction=outbound.
  let firstMessage = campaign?.firstMessage?.trim() ? fillTemplate(campaign.firstMessage, vars) : agent.firstMessage;
  let escalation = agent.escalation as Record<string, unknown>;
  if (direction === 'inbound' && agent.businessHoursEnabled) {
    const account = await db.account.findUnique({ where: { id: phoneNumber.accountId }, select: { holidays: true } });
    if (!isOpenNow(agent, account?.holidays ?? [])) {
      if (agent.afterHoursMessage) firstMessage = agent.afterHoursMessage;
      // Nobody is there to take a live transfer: the handover becomes a callback ticket instead.
      escalation = { ...escalation, sip_uri: '' };
    }
  }

  return NextResponse.json({
    account_id: phoneNumber.accountId,
    agent_id: agent.id,
    agent_name: agent.name,
    system_prompt: agent.systemPrompt + (campaign ? campaignPrompt(campaign, vars) : '') + languageInstruction(agent.language, false, 'voice'),
    campaign_id: campaign?.id ?? null,
    first_message: firstMessage,
    llm: { provider: agent.llmProvider, model: agent.llmModel },
    tts: { provider: agent.ttsProvider, voice_id: agent.ttsVoiceId },
    tools,
    escalation,
    // Still a hard cap, not real per-turn relevance — that's the whole
    // point of the search_knowledge_base tool above now covering the gap
    // this alone can't: this is just a small always-present baseline (a
    // FAQ's first few hundred words, say) so the agent has SOME context
    // without needing a tool round-trip for the most common questions.
    knowledge_base_context: (agent.knowledgeBase?.rawContext ?? '').slice(0, 4000),
    channels: agent.channels.map((c) => c.toLowerCase()),
    // the runtime starts a Twilio recording when this is on; Twilio reports it to calls/recording
    record_calls: agent.recordCalls,
  });
}
