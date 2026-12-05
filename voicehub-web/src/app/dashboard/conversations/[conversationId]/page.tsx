import Link from 'next/link';
import { waitUntil } from '@vercel/functions';
import { summariseConversation } from '@/lib/summaries';
import { notFound, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ArrowLeft, Robot, User, UserCircle, Ticket } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { sendWhatsappMessage, sendWhatsappTemplate, listWhatsappTemplates, fillTemplate } from '@/lib/whatsapp';
import TemplateSender from './TemplateSender';
import { sendThreadReply } from '@/lib/emailInbox';
import { ChatTurn, trimTurns } from '@/lib/textChatEngine';
import { handOffConversation } from '@/lib/handoff';
import { logActivity } from '@/lib/activity';
import { ConversationStatusBadge, contactLabel, channelLabel } from '@/components/ConversationStatusBadge';
import ReplyBox from '@/components/ReplyBox';
import { isConfigured } from '@/lib/integrations';

export default async function ConversationPage({
  params,
  searchParams,
}: {
  params: { conversationId: string };
  searchParams: { error?: string };
}) {
  const ws = await getWorkspace();
  const { accountId } = ws;
  const canManage = ws.can('AGENT_MANAGER');
  const path = `/dashboard/conversations/${params.conversationId}`;

  const [conversation, savedReplies] = await Promise.all([
    db.conversation.findFirst({
      where: { id: params.conversationId, accountId }, // scoped — can't open another tenant's thread
      include: { agent: { select: { id: true, name: true } }, tickets: { orderBy: { createdAt: 'desc' } }, assignedTo: { select: { id: true, name: true, email: true } } },
    }),
    db.savedReply.findMany({ where: { accountId }, orderBy: { title: 'asc' }, select: { id: true, title: true, body: true } }),
  ]);
  if (!conversation) notFound();
  const members = canManage
    ? (await db.accountUser.findMany({ where: { accountId, role: { in: ['OWNER', 'ADMIN', 'AGENT_MANAGER'] } }, include: { user: true } }))
      .map((m) => ({ id: m.userId, label: m.user.name ?? m.user.email }))
    : [];

  async function assign(formData: FormData) {
    'use server';
    const w = await getWorkspace();
    if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const raw = String(formData.get('assignee') ?? '');
    const assignee = raw === 'me' ? w.userId : raw || null;
    if (assignee) {
      const member = await db.accountUser.findUnique({ where: { accountId_userId: { accountId: w.accountId, userId: assignee } } });
      if (!member) throw new Error('That person isn’t in this workspace.');
    }
    await db.conversation.updateMany({ where: { id: params.conversationId, accountId: w.accountId }, data: { assignedToId: assignee } });
    await logActivity(w.accountId, w.email, 'conversation_assigned', { contact: conversation!.externalContactId });
    revalidatePath(path);
  }

  const turns = (conversation.turns as unknown as ChatTurn[]) ?? [];
  // Meta allows free-form replies for 24 hours after the customer's last message; after that, only templates
  const lastCustomerAt = [...turns].reverse().find((t) => t.role === 'user')?.t ?? 0;
  const windowClosed = conversation.channel === 'WHATSAPP' && Date.now() - lastCustomerAt > 24 * 3_600_000;
  const templates = canManage && windowClosed ? await listWhatsappTemplates() : [];

  async function sendTemplate(formData: FormData) {
    'use server';
    const w = await getWorkspace();
    if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const current = await db.conversation.findFirst({ where: { id: params.conversationId, accountId: w.accountId, channel: 'WHATSAPP' } });
    if (!current?.whatsappPhoneNumberId) redirect(`${path}?error=no_number`);
    const name = String(formData.get('name')), language = String(formData.get('language'));
    const template = (await listWhatsappTemplates()).find((t) => t.name === name && t.language === language);
    if (!template) redirect(`${path}?error=send_failed`);
    const values = formData.getAll('values').map((v) => String(v).trim().slice(0, 500));
    try {
      await sendWhatsappTemplate(current.whatsappPhoneNumberId, current.externalContactId, name, language, values);
    } catch (err) {
      console.error('[conversation] template send failed:', err);
      redirect(`${path}?error=template_failed`);
    }
    if (current.status !== 'HUMAN') await handOffConversation({ conversationId: current.id, accountId: w.accountId, reason: 'Staff messaged the customer' });
    const updated = trimTurns([...((current.turns as unknown as ChatTurn[]) ?? []), { role: 'staff', text: fillTemplate(template.body, values), t: Date.now() }]);
    await db.conversation.update({ where: { id: current.id }, data: { turns: updated as any } });
    await logActivity(w.accountId, w.email, 'whatsapp_template_sent', { template: name });
    revalidatePath(path);
  }

  const contact = contactLabel(conversation.channel, conversation.externalContactId);

  async function sendReply(formData: FormData) {
    'use server';
    const w = await getWorkspace();
    if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const text = String(formData.get('text') ?? '').trim();
    if (!text) return;

    const current = await db.conversation.findFirst({ where: { id: params.conversationId, accountId: w.accountId } });
    if (!current) notFound();

    if (current.channel === 'WHATSAPP') {
      if (!current.whatsappPhoneNumberId) redirect(`${path}?error=no_number`);
      if (!isConfigured('whatsapp')) redirect(`${path}?error=not_connected`);
      try {
        await sendWhatsappMessage(current.whatsappPhoneNumberId, current.externalContactId, text);
      } catch {
        // Most often Meta's 24-hour customer-service window has closed.
        redirect(`${path}?error=send_failed`);
      }
    }

    if (current.channel === 'EMAIL') {
      const account = await db.account.findUnique({ where: { id: w.accountId }, select: { inboundEmailKey: true } });
      if (!account?.inboundEmailKey || !isConfigured('email')) redirect(`${path}?error=email_off`);
      if (!(await sendThreadReply(current, account.inboundEmailKey, text))) redirect(`${path}?error=email_failed`);
    }

    // Replying takes the thread off the AI if it wasn't already.
    if (current.status !== 'HUMAN') {
      await handOffConversation({ conversationId: current.id, accountId: w.accountId, reason: 'Staff joined the conversation' });
    }

    const updated = trimTurns([
      ...((current.turns as unknown as ChatTurn[]) ?? []),
      { role: 'staff', text, t: Date.now() },
    ]);
    await db.conversation.update({ where: { id: current.id }, data: { turns: updated as any } });
    await logActivity(w.accountId, w.email, 'conversation_reply', { contact: current.externalContactId });
    revalidatePath(path);
  }

  async function setStatus(formData: FormData) {
    'use server';
    const w = await getWorkspace();
    if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const status = String(formData.get('status'));
    if (status !== 'AI' && status !== 'CLOSED') return;

    await db.conversation.updateMany({ where: { id: params.conversationId, accountId: w.accountId }, data: { status } });
    if (status === 'CLOSED') {
      await db.supportTicket.updateMany({
        where: { conversationId: params.conversationId, accountId: w.accountId, status: { not: 'RESOLVED' } },
        data: { status: 'RESOLVED' },
      });
      waitUntil(summariseConversation(params.conversationId));
    }
    await logActivity(w.accountId, w.email, status === 'CLOSED' ? 'conversation_closed' : 'conversation_returned_to_ai', { contact: params.conversationId });
    revalidatePath(path);
    revalidatePath('/dashboard', 'layout');
  }

  const errorText =
    searchParams.error === 'send_failed'
      ? "WhatsApp didn't accept the message. Meta only allows free-form replies within 24 hours of the customer's last message."
      : searchParams.error === 'not_connected'
        ? 'WhatsApp isn’t connected yet, so this reply wasn’t sent. Add the WhatsApp Cloud API keys under Settings → Setup.'
      : searchParams.error === 'email_off'
        ? 'Email sending isn’t set up, so this reply wasn’t sent. See Settings → Email inbox.'
      : searchParams.error === 'email_failed'
        ? 'The email couldn’t be sent. Try again in a minute.'
      : searchParams.error === 'template_failed'
        ? 'WhatsApp didn’t accept the template. Check it is still approved in Meta, then try again.'
      : searchParams.error === 'no_number'
        ? "This thread has no WhatsApp sender number recorded yet — it'll be filled in on the customer's next message."
        : null;

  return (
    <div className="max-w-5xl">
      <Link href="/dashboard/conversations" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft size={14} />Conversations</Link>

      <div data-rise className="mb-6 mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-title">{contact}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
            <span>{channelLabel(conversation.channel)}</span>·
            <Link href={`/dashboard/agents/${conversation.agent.id}`} className="link">{conversation.agent.name}</Link>·
            <ConversationStatusBadge status={conversation.status} />
            {conversation.assignedTo && <>·<span>Assigned to {conversation.assignedTo.id === ws.userId ? 'you' : conversation.assignedTo.name ?? conversation.assignedTo.email}</span></>}
          </div>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <form action={assign} className="vh-assign">
              <label className="sr-only" htmlFor="assignee">Assigned to</label>
              <select key={conversation.assignedToId ?? 'none'} id="assignee" name="assignee" defaultValue={conversation.assignedToId ?? ''}>
                <option value="">Unassigned</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.id === ws.userId ? `${m.label} (you)` : m.label}</option>)}
              </select>
              <button className="btn-ghost btn-sm">Assign</button>
            </form>
            {conversation.assignedToId !== ws.userId && (
              <form action={assign}><input type="hidden" name="assignee" value="me" /><button className="btn-ghost btn-sm">Assign to me</button></form>
            )}
            {conversation.status === 'HUMAN' && (
              <form action={setStatus}><input type="hidden" name="status" value="AI" /><button className="btn-ghost btn-sm"><Robot size={14} />Hand back to AI</button></form>
            )}
            {conversation.status !== 'CLOSED' && (
              <form action={setStatus}><input type="hidden" name="status" value="CLOSED" /><button className="btn-ghost btn-sm">Close</button></form>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.7fr_1fr]">
        <div className="space-y-4">
          {conversation.status === 'HUMAN' && conversation.handoffReason && (
            <div data-rise className="flex items-start gap-3 rounded-2xl border border-orange-500/30 bg-orange-50 px-4 py-3 text-sm">
              <UserCircle size={20} className="mt-px shrink-0 text-orange-600" />
              <div><span className="font-medium">Waiting for your team.</span> <span className="text-ink-soft">{conversation.handoffReason}</span></div>
            </div>
          )}

          <section data-rise className="panel space-y-4 p-5">
            {turns.map((t, i) => {
              const mine = t.role !== 'user';
              return (
                <div key={i} className={`flex gap-2.5 ${mine ? 'flex-row-reverse' : ''}`}>
                  <span className={`mt-5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${t.role === 'user' ? 'bg-canvas text-ink-soft' : t.role === 'staff' ? 'bg-orange-500 text-teal-950' : 'bg-teal-900 text-white'}`}>
                    {t.role === 'user' ? <User size={14} /> : t.role === 'staff' ? <UserCircle size={15} /> : <Robot size={14} />}
                  </span>
                  <div className={`max-w-[78%] ${mine ? 'text-right' : ''}`}>
                    <div className="mb-1 text-xs text-ink-muted">
                      {t.role === 'user' ? 'Customer' : t.role === 'staff' ? 'Your team' : conversation.agent.name} · {new Date(t.t).toLocaleString('en-ZA', { timeStyle: 'short', dateStyle: 'short', timeZone: 'Africa/Johannesburg' })}
                    </div>
                    <div className={`inline-block whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-left text-[15px] leading-relaxed ${
                      t.role === 'user' ? 'rounded-tl-md bg-canvas' : t.role === 'staff' ? 'rounded-tr-md bg-teal-900 text-white' : 'rounded-tr-md bg-teal-50'
                    }`}>
                      {t.text}
                    </div>
                  </div>
                </div>
              );
            })}
            {turns.length === 0 && <div className="text-sm text-ink-muted">No messages yet.</div>}
          </section>

          {errorText && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errorText}</div>}

          {canManage && windowClosed && (
            <section data-rise className="panel p-5" aria-labelledby="template-title">
              <h2 id="template-title" className="panel-title">The 24-hour window has closed</h2>
              <p className="mb-4 mt-0.5 text-sm text-ink-muted">WhatsApp only lets you message this customer with an approved template until they write again.</p>
              {templates.length
                ? <TemplateSender templates={templates} action={sendTemplate} />
                : <p className="text-sm text-ink-muted">No approved templates are available. Create one in Meta’s WhatsApp Manager{process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ? '' : ', and add WHATSAPP_BUSINESS_ACCOUNT_ID so VoiceHub can list them'}.</p>}
            </section>
          )}

          {canManage && !windowClosed && (
            <div data-rise>
              <ReplyBox
                action={sendReply}
                savedReplies={savedReplies}
                placeholder={conversation.status === 'HUMAN' ? 'Reply to the customer…' : 'Replying pauses the AI on this thread…'}
              />
            </div>
          )}
        </div>

        <aside data-rise className="panel h-fit p-5">
          {conversation.summary && (
            <div className="mb-5 border-b border-line pb-5">
              <h2 className="panel-title">Summary</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{conversation.summary}</p>
            </div>
          )}
          {conversation.channel !== 'WEBCHAT' && (
            <Link href={`/dashboard/customers/${encodeURIComponent(conversation.channel === 'WHATSAPP' ? `+${conversation.externalContactId}` : conversation.externalContactId)}`} className="btn-ghost mb-5 w-full justify-center">Customer history</Link>
          )}
          <h2 className="panel-title">Tickets</h2>
          <ul className="mt-3 space-y-2">
            {conversation.tickets.map((t) => (
              <li key={t.id} className="flex items-start gap-2.5 rounded-xl border border-line px-3 py-2.5 text-sm">
                <Ticket size={16} className="mt-0.5 shrink-0 text-ink-muted" />
                <div className="min-w-0">
                  <div className="font-medium">{t.subject}</div>
                  <div className="text-xs text-ink-muted">{t.priority.toLowerCase()} · {t.status.replace('_', ' ').toLowerCase()}</div>
                </div>
              </li>
            ))}
            {conversation.tickets.length === 0 && <li className="text-sm text-ink-muted">No tickets from this conversation.</li>}
          </ul>
          <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-ink-muted">Started</dt><dd>{conversation.createdAt.toLocaleDateString('en-ZA', { timeZone: 'Africa/Johannesburg' })}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-muted">Messages</dt><dd className="tabular-nums">{turns.length}</dd></div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
