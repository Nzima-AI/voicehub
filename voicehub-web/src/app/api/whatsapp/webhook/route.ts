import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { sendWhatsappMessage, toE164 } from '@/lib/whatsapp';
import { handleInboundText } from '@/lib/inboundText';
import { verifyWhatsappSignature } from '@/lib/hmac';
import { checkRateLimit } from '@/lib/rateLimit';
import { featureAllowed } from '@/lib/plan';

/**
 * GET — Meta's one-time webhook verification handshake when you register
 * this URL in the WhatsApp Cloud API console.
 */
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('hub.mode');
  const token = req.nextUrl.searchParams.get('hub.verify_token');
  const challenge = req.nextUrl.searchParams.get('hub.challenge');

  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (mode === 'subscribe' && expected && token === expected) {
    return new Response(challenge ?? '', { status: 200 });
  }
  return new Response('Verification failed', { status: 403 });
}

/**
 * POST — incoming WhatsApp messages. Resolves which agent owns the
 * business number the message was sent to (reusing PhoneNumber.e164 — the
 * same table voice numbers live in, since a tenant can point one number at
 * both channels), runs it through the shared text-chat engine, and sends
 * the reply straight back over WhatsApp. Once handed over to a person, the
 * AI stays quiet and staff reply from /dashboard/conversations.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  if (!verifyWhatsappSignature(rawBody, req.headers.get('x-hub-signature-256'))) {
    return new Response('Invalid signature', { status: 403 });
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const entry = body?.entry?.[0]?.changes?.[0]?.value;
  const message = entry?.messages?.[0];
  if (message?.type !== 'text' || typeof message.text?.body !== 'string' || typeof message.from !== 'string') {
    return NextResponse.json({ ok: true }); // status updates, non-text messages, etc. — nothing to do
  }

  const fromWaId = message.from; // e.g. "27821234567", no plus

  // Signature verification proves this request came from Meta, but says
  // nothing about how many genuinely-signed messages one contact can send
  // per minute — without this, a chatty (or malicious) contact could drive
  // unbounded LLM cost. 20/min is generous for a real conversation.
  const rateCheck = await checkRateLimit(`whatsapp_sender:${fromWaId}`, { limit: 20, windowMs: 60_000 });
  if (!rateCheck.allowed) {
    return NextResponse.json({ ok: true, note: 'Rate limited' });
  }

  const phoneNumberId = entry.metadata?.phone_number_id;
  const displayNumber = entry.metadata?.display_phone_number;
  if (typeof phoneNumberId !== 'string' || !/^\d+$/.test(phoneNumberId) || typeof displayNumber !== 'string') {
    return NextResponse.json({ error: 'Missing WhatsApp number metadata' }, { status: 400 });
  }
  const businessNumber = toE164(displayNumber);
  const userText = message.text.body;

  const phoneNumber = await db.phoneNumber.findUnique({
    where: { e164: businessNumber },
    include: { agent: { include: { knowledgeBase: true } } },
  });

  if (!phoneNumber?.agent?.isActive || !phoneNumber.agent.channels.includes('WHATSAPP')) {
    return NextResponse.json({ ok: true, note: 'No WhatsApp-enabled agent for this number' });
  }

  const agent = phoneNumber.agent;
  if (!(await featureAllowed(agent.accountId, 'whatsapp'))) {
    console.error('[whatsapp] message ignored: the workspace plan does not include WhatsApp', agent.accountId);
    return NextResponse.json({ ok: true, note: 'Plan does not include WhatsApp' });
  }

  const conversation = await db.conversation.upsert({
    where: { agentId_channel_externalContactId: { agentId: agent.id, channel: 'WHATSAPP', externalContactId: fromWaId } },
    create: {
      accountId: phoneNumber.accountId, agentId: agent.id, channel: 'WHATSAPP', externalContactId: fromWaId,
      turns: [], whatsappPhoneNumberId: phoneNumberId,
    },
    update: { whatsappPhoneNumberId: phoneNumberId },
  });

  const { reply } = await handleInboundText(agent, conversation, userText);
  if (reply) await sendWhatsappMessage(phoneNumberId, fromWaId, reply);

  return NextResponse.json({ ok: true });
}
