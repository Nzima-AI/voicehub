import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyRuntimeSignature } from '@/lib/hmac';
import { toOpenAiFunctionDefs, getSearchKnowledgeBaseToolDef } from '@/lib/toolSchema';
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

  const agent = phoneNumber.agent;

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

  // Only ever swap the greeting for INBOUND calls. An outbound campaign
  // call happening outside business hours is still the business calling
  // the lead — telling them "we're closed" would be nonsensical there, so
  // this deliberately never runs for direction=outbound.
  let firstMessage = agent.firstMessage;
  if (direction === 'inbound' && agent.businessHoursEnabled && agent.afterHoursMessage) {
    if (!isWithinBusinessHours(agent.businessHoursStart, agent.businessHoursEnd)) {
      firstMessage = agent.afterHoursMessage;
    }
  }

  return NextResponse.json({
    account_id: phoneNumber.accountId,
    agent_id: agent.id,
    agent_name: agent.name,
    system_prompt: agent.systemPrompt,
    first_message: firstMessage,
    llm: { provider: agent.llmProvider, model: agent.llmModel },
    tts: { provider: agent.ttsProvider, voice_id: agent.ttsVoiceId },
    tools,
    escalation: agent.escalation,
    // Still a hard cap, not real per-turn relevance — that's the whole
    // point of the search_knowledge_base tool above now covering the gap
    // this alone can't: this is just a small always-present baseline (a
    // FAQ's first few hundred words, say) so the agent has SOME context
    // without needing a tool round-trip for the most common questions.
    knowledge_base_context: (agent.knowledgeBase?.rawContext ?? '').slice(0, 4000),
    channels: agent.channels.map((c) => c.toLowerCase()),
  });
}

/** Same Africa/Johannesburg single-timezone assumption used for campaign calling windows. */
function isWithinBusinessHours(startHHMM: string, endHHMM: string): boolean {
  const nowInJhb = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Johannesburg',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());

  return nowInJhb >= startHHMM && nowInJhb <= endHHMM;
}
