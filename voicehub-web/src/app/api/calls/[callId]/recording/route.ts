import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

/** Streams a call's recording from Twilio to a signed-in member of its workspace. */
export async function GET(req: NextRequest, { params }: { params: { callId: string } }) {
  const ws = await getWorkspace().catch(() => null);
  if (!ws) return new Response('Sign in to listen.', { status: 401 });
  const call = await db.call.findFirst({ where: { id: params.callId, accountId: ws.accountId }, select: { recordingSid: true } });
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN;
  if (!call?.recordingSid || !sid || !token) return new Response('No recording for this call.', { status: 404 });

  const upstream = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Recordings/${encodeURIComponent(call.recordingSid)}.mp3`, {
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
      ...(req.headers.get('range') ? { Range: req.headers.get('range')! } : {}),
    },
  });
  if (!upstream.ok && upstream.status !== 206) return new Response('The recording isn’t available.', { status: 502 });
  const headers = new Headers({ 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, no-store' });
  for (const h of ['content-length', 'content-range', 'accept-ranges']) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
