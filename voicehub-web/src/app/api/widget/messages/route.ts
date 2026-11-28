import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ChatTurn } from '@/lib/textChatEngine';
import { checkRateLimit } from '@/lib/rateLimit';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

// The widget polls every few seconds while a person owns the thread.
const POLL_LIMIT = { limit: 30, windowMs: 60_000 };

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * GET /api/widget/messages?token=WIDGET_TOKEN&sessionId=...&since=EPOCH_MS
 *
 * Staff replies (role 'staff') newer than `since` for one webchat session,
 * plus the thread's status so the widget knows when to stop polling. Only
 * staff turns are returned — the visitor already has their own messages and
 * the AI's replies from /api/widget/chat.
 */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token');
  const sessionId = req.nextUrl.searchParams.get('sessionId');
  const since = Number(req.nextUrl.searchParams.get('since') ?? 0) || 0;

  if (!token || !sessionId) {
    return NextResponse.json({ error: 'Missing token or sessionId' }, { status: 400, headers: CORS_HEADERS });
  }

  const rateCheck = await checkRateLimit(`widget_poll:${sessionId}`, POLL_LIMIT);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: 'Polling too fast' },
      { status: 429, headers: { ...CORS_HEADERS, 'Retry-After': String(rateCheck.retryAfterSeconds) } }
    );
  }

  const agent = await db.agent.findUnique({ where: { widgetToken: token }, select: { id: true } });
  if (!agent) {
    return NextResponse.json({ error: 'Unknown widget' }, { status: 404, headers: CORS_HEADERS });
  }

  const conversation = await db.conversation.findUnique({
    where: { agentId_channel_externalContactId: { agentId: agent.id, channel: 'WEBCHAT', externalContactId: sessionId } },
    select: { status: true, turns: true },
  });
  if (!conversation) {
    return NextResponse.json({ status: 'AI', messages: [] }, { headers: CORS_HEADERS });
  }

  const messages = ((conversation.turns as unknown as ChatTurn[]) ?? [])
    .filter((t) => t.role === 'staff' && t.t > since)
    .map((t) => ({ text: t.text, t: t.t }));

  return NextResponse.json({ status: conversation.status, messages }, { headers: CORS_HEADERS });
}
