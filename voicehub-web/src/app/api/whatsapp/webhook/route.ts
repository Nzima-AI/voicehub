import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { sendWhatsappMessage, toE164 } from '@/lib/whatsapp';
import { generateChatReply, ChatTurn, trimTurns } from '@/lib/textChatEngine';
import { verifyWhatsappSignature } from '@/lib/hmac';
import { checkRateLimit } from '@/lib/rateLimit';

/**
 * GET — Meta's one-time webhook verification handshake when you register
 * this URL in the WhatsApp Cloud API console.
 */
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('hub.mode');
  const token = req.nextUrl.searchParams.get('hub.verify_token');
  const challenge = req.nextUrl.searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(challenge ?? '', { status: 200 });
  }
  return new Response('Verification failed', { status: 403 });
}

/**
 * POST — incoming WhatsApp messages. Resolves which agent owns the
 * business number the message was sent to (reusing PhoneNumber.e164 — the
 * same table voice numbers live in, since a tenant can point one number at
 * both channels), runs it through the shared text-chat engine, and sends
 * the reply straight back over WhatsApp.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  if (!verifyWhatsappSignature(rawBody, req.headers.get('x-hub-signature-256'))) {
    return new Response('Invalid signature', { status: 403 });
  }

  const body = JSON.parse(rawBody);

  const entry = body?.entry?.[0]?.changes?.[0]?.value;
  const message = entry?.messages?.[0];
  if (!message || message.type !== 'text') {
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
  const businessNumber = toE164(entry.metadata?.display_phone_number ?? '');
  const userText = message.text.body;

  const phoneNumber = await db.phoneNumber.findUnique({
    where: { e164: businessNumber },
    include: { agent: { include: { knowledgeBase: true } } },
  });

  if (!phoneNumber?.agent || !phoneNumber.agent.channels.includes('WHATSAPP')) {
    return NextResponse.json({ ok: true, note: 'No WhatsApp-enabled agent for this number' });
  }

  const agent = phoneNumber.agent;

  const conversation = await db.conversation.upsert({
    where: { agentId_channel_externalContactId: { agentId: agent.id, channel: 'WHATSAPP', externalContactId: fromWaId } },
    create: { accountId: phoneNumber.accountId, agentId: agent.id, channel: 'WHATSAPP', externalContactId: fromWaId, turns: [] },
    update: {},
  });

  const history = (conversation.turns as unknown as ChatTurn[]) ?? [];

  const replyText = await generateChatReply(
    {
      id: agent.id,
      accountId: phoneNumber.accountId,
      systemPrompt: agent.systemPrompt,
      llmModel: agent.llmModel,
      tools: agent.tools,
      knowledgeBaseId: agent.knowledgeBaseId,
      knowledgeBaseContext: agent.knowledgeBase?.rawContext ?? '',
    },
    history,
    userText
  );

  const now = Date.now();
  const updatedTurns: ChatTurn[] = trimTurns([
    ...history,
    { role: 'user', text: userText, t: now },
    { role: 'assistant', text: replyText, t: Date.now() },
  ]);

  await db.conversation.update({ where: { id: conversation.id }, data: { turns: updatedTurns as any } });

  await sendWhatsappMessage(phoneNumberId, fromWaId, replyText);

  return NextResponse.json({ ok: true });
}
