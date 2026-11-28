import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import { sendWhatsappMessage } from '@/lib/whatsapp';
import { ChatTurn, trimTurns } from '@/lib/textChatEngine';
import { handOffConversation } from '@/lib/handoff';
import { ConversationStatusBadge, contactLabel } from '@/components/ConversationStatusBadge';

export default async function ConversationPage({
  params,
  searchParams,
}: {
  params: { conversationId: string };
  searchParams: { error?: string };
}) {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;
  const canManage = hasRole(role, 'AGENT_MANAGER');
  const path = `/dashboard/conversations/${params.conversationId}`;

  const conversation = await db.conversation.findFirst({
    where: { id: params.conversationId, accountId }, // scoped — can't open another tenant's thread
    include: {
      agent: { select: { name: true } },
      tickets: { orderBy: { createdAt: 'desc' } },
    },
  });
  if (!conversation) notFound();

  const turns = (conversation.turns as unknown as ChatTurn[]) ?? [];

  async function sendReply(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');
    const text = String(formData.get('text') ?? '').trim();
    if (!text) return;

    const current = await db.conversation.findFirst({ where: { id: params.conversationId, accountId } });
    if (!current) notFound();

    if (current.channel === 'WHATSAPP') {
      if (!current.whatsappPhoneNumberId) redirect(`${path}?error=no_number`);
      try {
        await sendWhatsappMessage(current.whatsappPhoneNumberId, current.externalContactId, text);
      } catch {
        // Most often Meta's 24-hour customer-service window has closed.
        redirect(`${path}?error=send_failed`);
      }
    }

    // Replying takes the thread off the AI if it wasn't already.
    if (current.status !== 'HUMAN') {
      await handOffConversation({ conversationId: current.id, accountId, reason: 'Staff joined the conversation' });
    }

    const updated = trimTurns([
      ...((current.turns as unknown as ChatTurn[]) ?? []),
      { role: 'staff', text, t: Date.now() },
    ]);
    await db.conversation.update({ where: { id: current.id }, data: { turns: updated as any } });
    revalidatePath(path);
  }

  async function setStatus(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');
    const status = String(formData.get('status'));
    if (status !== 'AI' && status !== 'CLOSED') return;

    await db.conversation.updateMany({ where: { id: params.conversationId, accountId }, data: { status } });
    if (status === 'CLOSED') {
      await db.supportTicket.updateMany({
        where: { conversationId: params.conversationId, accountId, status: { not: 'RESOLVED' } },
        data: { status: 'RESOLVED' },
      });
    }
    revalidatePath(path);
    revalidatePath('/dashboard/conversations');
  }

  const errorText =
    searchParams.error === 'send_failed'
      ? "WhatsApp didn't accept the message. Meta only allows free-form replies within 24 hours of the customer's last message."
      : searchParams.error === 'no_number'
        ? "This thread has no WhatsApp sender number recorded yet — it'll be filled in on the customer's next message."
        : null;

  return (
    <div className="max-w-3xl">
      <Link href="/dashboard/conversations" className="text-sm text-slate-500 hover:underline">← Conversations</Link>

      <div className="flex items-start justify-between mt-2 mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-teal-900">{contactLabel(conversation.channel, conversation.externalContactId)}</h1>
          <div className="text-sm text-slate-500 mt-1">
            {conversation.channel === 'WHATSAPP' ? 'WhatsApp' : 'Web chat'} · {conversation.agent.name} ·{' '}
            <ConversationStatusBadge status={conversation.status} />
          </div>
          {conversation.status === 'HUMAN' && conversation.handoffReason && (
            <div className="text-sm text-amber-700 mt-2">Handed over: {conversation.handoffReason}</div>
          )}
        </div>

        {canManage && (
          <div className="flex gap-2 shrink-0">
            {conversation.status === 'HUMAN' && (
              <form action={setStatus}>
                <input type="hidden" name="status" value="AI" />
                <button className="text-sm border border-slate-300 rounded-md px-3 py-1.5">Hand back to AI</button>
              </form>
            )}
            {conversation.status !== 'CLOSED' && (
              <form action={setStatus}>
                <input type="hidden" name="status" value="CLOSED" />
                <button className="text-sm border border-slate-300 rounded-md px-3 py-1.5">Close</button>
              </form>
            )}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 mb-4">
        {turns.map((t, i) => (
          <div key={i} className={t.role === 'user' ? 'text-left' : 'text-right'}>
            <div className="text-xs text-slate-400 mb-0.5">
              {t.role === 'user' ? 'Customer' : t.role === 'staff' ? 'Team' : 'AI agent'} ·{' '}
              {new Date(t.t).toLocaleString('en-ZA')}
            </div>
            <div
              className={`inline-block max-w-[80%] text-sm px-3 py-2 rounded-lg whitespace-pre-wrap text-left ${
                t.role === 'user' ? 'bg-slate-100' : t.role === 'staff' ? 'bg-teal-900 text-white' : 'bg-blue-50'
              }`}
            >
              {t.text}
            </div>
          </div>
        ))}
        {turns.length === 0 && <div className="text-sm text-slate-400">No messages yet.</div>}
      </div>

      {errorText && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md p-3 mb-3">{errorText}</div>}

      {canManage && (
        <form action={sendReply} className="flex gap-2 mb-8">
          <textarea
            name="text" required rows={2}
            className="flex-1 border border-slate-300 rounded-md px-3 py-2 text-sm"
            placeholder={conversation.status === 'HUMAN' ? 'Reply to the customer…' : 'Replying pauses the AI on this thread…'}
          />
          <button type="submit" className="bg-teal-900 text-white rounded-md px-5 py-2 text-sm font-medium self-end">Send</button>
        </form>
      )}

      {conversation.tickets.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-slate-700 mb-2">Tickets from this conversation</h2>
          <ul className="text-sm space-y-1">
            {conversation.tickets.map((t) => (
              <li key={t.id} className="text-slate-600">
                {t.subject} <span className="text-xs text-slate-400">· {t.status.replace('_', ' ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
