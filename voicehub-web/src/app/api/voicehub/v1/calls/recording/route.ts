import { NextRequest } from 'next/server';
import twilio from 'twilio';
import { db } from '@/lib/db';
import { appUrl } from '@/lib/signedLinks';

/**
 * Twilio's recording status callback, set by the runtime when it starts a
 * recording. Signed with the Twilio auth token like any Twilio webhook.
 * Only the recording's id is stored; the audio stays at Twilio and is
 * streamed to signed-in staff through /api/calls/[callId]/recording.
 */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const params: Record<string, string> = {};
  new URLSearchParams(raw).forEach((v, k) => { params[k] = v; });

  const url = `${appUrl()}${req.nextUrl.pathname}${req.nextUrl.search}`;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token || !twilio.validateRequest(token, req.headers.get('x-twilio-signature') ?? '', url, params)) {
    return new Response('Invalid signature', { status: 403 });
  }
  if (params.RecordingStatus !== 'completed' || !params.CallSid || !params.RecordingSid) return new Response('OK');

  const data = { recordingSid: params.RecordingSid, recordingSeconds: Number(params.RecordingDuration) || null };
  // The call row is written by call_ended, which normally lands first; give it a moment if not.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { count } = await db.call.updateMany({ where: { callSid: params.CallSid }, data });
    if (count) return new Response('OK');
    await new Promise((r) => setTimeout(r, 2000));
  }
  console.error('[recording] no call row for', params.CallSid);
  return new Response('Call not found', { status: 404 }); // Twilio retries on a non-2xx
}
