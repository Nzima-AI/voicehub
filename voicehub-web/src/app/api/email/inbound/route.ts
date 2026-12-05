import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { accountForRecipients, fetchReceivedEmail, htmlToText, isAutomated, newestPart, sendThreadReply, verifyResendWebhook } from '@/lib/emailInbox';
import { handleInboundText } from '@/lib/inboundText';
import { handOffConversation } from '@/lib/handoff';
import { trimTurns, type ChatTurn } from '@/lib/textChatEngine';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Resend's email.received webhook. The webhook carries only metadata, so the
 * body is fetched from Resend. A 2xx tells Resend not to retry; anything we
 * choose to ignore still answers 200.
 */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const secret = process.env.RESEND_INBOUND_SECRET;
  if (!secret || !verifyResendWebhook(raw, req.headers, secret)) return new NextResponse('Invalid signature', { status: 401 });

  const event = JSON.parse(raw);
  if (event.type !== 'email.received') return NextResponse.json({ ok: true, ignored: event.type });
  const data = event.data ?? {};
  const recipients: string[] = [...(data.to ?? []), ...(data.cc ?? []), ...(data.received_for ?? [])];
  const account = await accountForRecipients(recipients);
  if (!account?.emailAgentId) return NextResponse.json({ ok: true, ignored: 'no inbox for that address' });

  const from = String(data.from ?? '').toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+$/.test(from) || from === String(process.env.EMAIL_FROM ?? '').toLowerCase().replace(/^.*<|>.*$/g, '')) {
    return NextResponse.json({ ok: true, ignored: 'sender' });
  }

  const email = await fetchReceivedEmail(data.email_id);
  if (isAutomated(from, email.headers)) return NextResponse.json({ ok: true, ignored: 'automated' });
  const body = newestPart(email.text ?? htmlToText(email.html ?? '')).slice(0, 8000);
  if (!body) return NextResponse.json({ ok: true, ignored: 'empty' });

  const agent = await db.agent.findFirst({ where: { id: account.emailAgentId, accountId: account.id }, include: { knowledgeBase: true } });
  if (!agent) return NextResponse.json({ ok: true, ignored: 'agent gone' });

  const messageId = data.message_id ?? email.message_id ?? null;
  const subject = (data.subject ?? email.subject ?? '').slice(0, 300) || null;
  let conversation = await db.conversation.upsert({
    where: { agentId_channel_externalContactId: { agentId: agent.id, channel: 'EMAIL', externalContactId: from } },
    create: { accountId: account.id, agentId: agent.id, channel: 'EMAIL', externalContactId: from, emailSubject: subject, emailMessageIds: messageId ? [messageId] : [] },
    update: { emailSubject: subject ?? undefined, ...(messageId ? { emailMessageIds: { push: messageId } } : {}) },
  });
  if (messageId && conversation.emailMessageIds.filter((m) => m === messageId).length > 1) {
    return NextResponse.json({ ok: true, ignored: 'duplicate' }); // Resend retried a message we already have
  }
  const text = body;

  if (account.emailAutoReply) {
    const { reply } = await handleInboundText(agent, conversation, text);
    conversation = (await db.conversation.findUnique({ where: { id: conversation.id } }))!;
    if (reply) await sendThreadReply(conversation, account.inboundEmailKey!, reply);
  } else {
    // straight to the team: keep the message and put the thread in Needs a person
    const turns = trimTurns([...((conversation.turns as unknown as ChatTurn[]) ?? []), { role: 'user', text, t: Date.now() }]);
    await db.conversation.update({ where: { id: conversation.id }, data: { turns: turns as any } });
    if (conversation.status !== 'HUMAN') await handOffConversation({ conversationId: conversation.id, accountId: account.id, reason: subject ? `Email: ${subject}` : 'New email' });
  }
  return NextResponse.json({ ok: true });
}
