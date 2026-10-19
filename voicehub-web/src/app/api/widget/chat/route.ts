import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { generateChatReply, ChatTurn, trimTurns } from '@/lib/textChatEngine';
import { checkRateLimit } from '@/lib/rateLimit';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*', // this endpoint is meant to be called from arbitrary tenant sites
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

// Two independent limits: a generous per-session cap (a real visitor
// chatting normally never hits this) and a tighter per-IP cap (catches a
// single abuser cycling sessionIds to dodge the per-session limit).
const SESSION_LIMIT = { limit: 20, windowMs: 60_000 };
const IP_LIMIT = { limit: 60, windowMs: 60_000 };

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * POST /api/widget/chat
 * body: { widgetToken, sessionId, message }
 *
 * `widgetToken` is deliberately public — see Agent.widgetToken and
 * /dashboard/agents/[agentId]/widget — it identifies which agent answers,
 * not an account-scoped secret. `sessionId` is a random id the widget script
 * (public/widget.js) generates once per browser and keeps in localStorage,
 * so a returning visitor keeps their conversation history.
 */
export async function POST(req: NextRequest) {
  const { widgetToken, sessionId, message } = await req.json();

  if (!widgetToken || !sessionId || !message) {
    return NextResponse.json({ error: 'Missing widgetToken, sessionId, or message' }, { status: 400, headers: CORS_HEADERS });
  }

  const sourceIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';

  const sessionCheck = await checkRateLimit(`widget_session:${sessionId}`, SESSION_LIMIT);
  if (!sessionCheck.allowed) {
    return NextResponse.json(
      { error: 'Too many messages — please slow down.' },
      { status: 429, headers: { ...CORS_HEADERS, 'Retry-After': String(sessionCheck.retryAfterSeconds) } }
    );
  }

  const ipCheck = await checkRateLimit(`widget_ip:${sourceIp}`, IP_LIMIT);
  if (!ipCheck.allowed) {
    return NextResponse.json(
      { error: 'Too many messages from this network — please try again shortly.' },
      { status: 429, headers: { ...CORS_HEADERS, 'Retry-After': String(ipCheck.retryAfterSeconds) } }
    );
  }

  const agent = await db.agent.findUnique({
    where: { widgetToken },
    include: { knowledgeBase: true },
  });

  if (!agent || !agent.isActive || !agent.channels.includes('WEBCHAT')) {
    return NextResponse.json({ error: 'This agent is not available for web chat.' }, { status: 404, headers: CORS_HEADERS });
  }

  const conversation = await db.conversation.upsert({
    where: { agentId_channel_externalContactId: { agentId: agent.id, channel: 'WEBCHAT', externalContactId: sessionId } },
    create: { accountId: agent.accountId, agentId: agent.id, channel: 'WEBCHAT', externalContactId: sessionId, turns: [] },
    update: {},
  });

  const history = (conversation.turns as unknown as ChatTurn[]) ?? [];

  const replyText = await generateChatReply(
    {
      id: agent.id,
      accountId: agent.accountId,
      systemPrompt: agent.systemPrompt,
      llmModel: agent.llmModel,
      tools: agent.tools,
      knowledgeBaseId: agent.knowledgeBaseId,
      knowledgeBaseContext: agent.knowledgeBase?.rawContext ?? '',
    },
    history,
    message
  );

  const updatedTurns = trimTurns([
    ...history,
    { role: 'user', text: message, t: Date.now() },
    { role: 'assistant', text: replyText, t: Date.now() },
  ]);

  await db.conversation.update({ where: { id: conversation.id }, data: { turns: updatedTurns as any } });

  return NextResponse.json({ reply: replyText }, { headers: CORS_HEADERS });
}
