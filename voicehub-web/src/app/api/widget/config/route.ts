import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { widgetVoiceKind } from '@/lib/widgetVoice';

const CORS_HEADERS = { 'Access-Control-Allow-Origin': '*' };

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token');
  if (!token) return NextResponse.json({ error: 'Missing token' }, { status: 400, headers: CORS_HEADERS });

  const agent = await db.agent.findUnique({ where: { widgetToken: token } });
  if (!agent || !agent.isActive || !agent.channels.includes('WEBCHAT')) {
    return NextResponse.json({ error: 'Not available' }, { status: 404, headers: CORS_HEADERS });
  }

  const voice = await db.connection.findUnique({
    where: { accountId_kind: { accountId: agent.accountId, kind: widgetVoiceKind(agent.id) } },
    select: { id: true },
  });
  return NextResponse.json(
    { agentName: agent.name, firstMessage: agent.firstMessage ?? 'Hi! How can I help you today?', voiceEnabled: Boolean(voice) },
    { headers: CORS_HEADERS }
  );
}
