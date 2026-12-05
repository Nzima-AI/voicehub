import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, ChatsCircle, EnvelopeSimple, Globe, PhoneCall, Ticket, UsersThree, WhatsappLogo } from '@phosphor-icons/react/dist/ssr';
import { getWorkspace } from '@/lib/workspace';
import { findCustomerRecords } from '@/lib/privacy';
import { channelLabel } from '@/components/ConversationStatusBadge';
import type { ChatTurn } from '@/lib/textChatEngine';

export const dynamic = 'force-dynamic';

interface Entry { at: Date; kind: string; icon: typeof ChatsCircle; title: string; detail: string | null; href?: string }

const ICONS = { WHATSAPP: WhatsappLogo, EMAIL: EnvelopeSimple, WEBCHAT: Globe, VOICE: PhoneCall } as Record<string, typeof ChatsCircle>;
const when = (d: Date) => d.toLocaleString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Johannesburg' });

/** One customer's history across every channel, newest first. */
export default async function CustomerPage({ params }: { params: { contact: string } }) {
  const ws = await getWorkspace();
  const contact = decodeURIComponent(params.contact);
  const found = await findCustomerRecords(ws.accountId, contact);

  const entries: Entry[] = found ? [
    ...found.conversations.map((c) => {
      const turns = (c.turns as unknown as ChatTurn[]) ?? [];
      const last = turns[turns.length - 1];
      return { at: c.updatedAt, kind: channelLabel(c.channel), icon: ICONS[c.channel] ?? ChatsCircle, title: c.emailSubject ?? `${turns.length} ${turns.length === 1 ? 'message' : 'messages'}`, detail: c.summary ?? last?.text ?? null, href: `/dashboard/conversations/${c.id}` };
    }),
    ...found.calls.map((c) => ({ at: c.createdAt, kind: 'Call', icon: PhoneCall, title: `${c.durationMin ? `${c.durationMin.toFixed(1)} min` : 'Call'}${c.escalated ? ', transferred to a person' : ''}`, detail: c.summary, href: `/dashboard/calls/${c.id}` })),
    ...found.tickets.map((t) => ({ at: t.createdAt, kind: 'Ticket', icon: Ticket, title: t.subject, detail: `${t.status.replace('_', ' ').toLowerCase()} · ${t.priority.toLowerCase()} priority`, href: '/dashboard/tickets' })),
    ...found.leads.map((l) => ({ at: l.createdAt, kind: 'Lead', icon: UsersThree, title: l.name ?? 'Lead', detail: `Stage: ${l.stage}${l.notes ? ` · ${l.notes}` : ''}`, href: '/dashboard/leads' })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime()) : [];
  const name = found?.leads.find((l) => l.name)?.name ?? found?.tickets.find((t) => t.name)?.name ?? null;

  return (
    <div className="max-w-3xl">
      <Link href="/dashboard/customers" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft size={14} />Customers</Link>
      <div data-rise className="mb-6 mt-3">
        <h1 className="page-title break-all">{name ?? contact}</h1>
        <p className="page-lead">
          {name ? `${contact} · ` : ''}{entries.length ? `${entries.length} ${entries.length === 1 ? 'interaction' : 'interactions'}` : found ? 'Nothing stored for this customer yet.' : 'Enter a full phone number or email address.'}
        </p>
      </div>
      <ol data-rise className="vh-timeline">
        {entries.map((e, i) => (
          <li key={i}>
            <span className="vh-timeline-dot"><e.icon size={15} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-ink-muted">{e.kind} · {when(e.at)}</p>
              <p className="mt-0.5 font-medium">{e.title}</p>
              {e.detail && <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-ink-soft">{e.detail}</p>}
            </div>
            {e.href && <Link href={e.href} className="vh-round-sm" aria-label={`Open ${e.kind.toLowerCase()}`}><ArrowUpRight size={15} /></Link>}
          </li>
        ))}
      </ol>
    </div>
  );
}
