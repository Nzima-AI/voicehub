import StageBoard from '@/components/insights/StageBoard';
import { channelLabel } from '@/components/ConversationStatusBadge';
import BoardCard from '@/components/insights/BoardCard';
import { Globe, PhoneCall, Ticket, WhatsappLogo } from '@phosphor-icons/react/dist/ssr';
import { getWorkspace } from '@/lib/workspace';
import { db } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import TicketStatusSelect from '@/components/TicketStatusSelect';
import { logActivity } from '@/lib/activity';
import { emitEvent } from '@/lib/webhooks';

export default async function TicketsPage({ searchParams }: { searchParams: { view?: string } }) {
  const workspace = await getWorkspace();
  const { accountId } = workspace;
  const canManage = workspace.can('AGENT_MANAGER');

  const tickets = await db.supportTicket.findMany({
    where: { accountId },
    include: { conversation: { select: { channel: true } } },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });

  async function updateStatus(formData: FormData) {
    'use server';
    const workspace = await getWorkspace();
    if (!workspace.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const { accountId } = workspace;

    const ticketId = String(formData.get('ticketId'));
    const status = String(formData.get('status'));

    await db.supportTicket.updateMany({
      where: { id: ticketId, accountId }, // scoped — can't touch another tenant's ticket
      data: { status: status as any },
    });
    await logActivity(accountId, workspace.email, 'ticket_status_changed', { reason: status.toLowerCase() });
    await emitEvent(accountId, 'ticket.updated', { ticket_id: ticketId, status: status.toLowerCase() });
    revalidatePath('/dashboard/tickets');
  }

  return (
    <div>
      <header className="vh-page-heading mb-5">
        <div><h1>Support tickets</h1><p>Track open cases from first contact to resolution.</p></div>
        <nav className="flex gap-2" aria-label="View options">
          <Link href="/dashboard/tickets" className={searchParams.view !== 'table' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}>Board</Link>
          <Link href="/dashboard/tickets?view=table" className={searchParams.view === 'table' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}>Table</Link>
        </nav>
      </header>
      {searchParams.view !== 'table' ? <StageBoard columns={[
        { status: 'OPEN', title: 'Open' },
        { status: 'IN_PROGRESS', title: 'In progress' },
        { status: 'RESOLVED', title: 'Resolved' },
      ].map(({ status, title }) => ({
        title, cards: tickets.filter((ticket) => ticket.status === status).map((ticket) => ({
          id: ticket.id, content: <BoardCard
            person={ticket.name ?? ticket.phone ?? 'Customer'}
            detail={[ticket.name ? ticket.phone : null, ticket.conversation ? channelLabel(ticket.conversation.channel) : ticket.callSid ? 'Voice call' : null].filter(Boolean).join(' · ')}
            icon={ticket.conversation?.channel === 'WHATSAPP' ? WhatsappLogo : ticket.conversation ? Globe : ticket.callSid ? PhoneCall : Ticket}
            title={ticket.subject}
            meta={`${ticket.createdAt.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' })} · ${PRIORITY_LABEL[ticket.priority] ?? ticket.priority}`}
            description={ticket.description}
            href={ticket.conversationId ? `/dashboard/conversations/${ticket.conversationId}` : null}
            phone={ticket.phone}
            highlight={ticket.priority === 'HIGH' || ticket.priority === 'URGENT'}
            status={canManage ? <TicketStatusSelect ticketId={ticket.id} currentStatus={ticket.status} action={updateStatus} /> : undefined}
          />,
        })),
      }))} /> : <div className="overflow-x-auto">
      <table className="data-table min-w-[640px]">
        <thead>
          <tr>
            <th className="p-3">Subject</th>
            <th className="p-3">Caller</th>
            <th className="p-3">Source</th>
            <th className="p-3">Priority</th>
            <th className="p-3">Status</th>
            <th className="p-3">Raised</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((t) => (
            <tr key={t.id} className="border-t border-line">
              <td className="p-3">
                <div className="font-medium">{t.subject}</div>
                {t.description && <div className="text-xs text-ink-muted mt-0.5">{t.description}</div>}
              </td>
              <td className="p-3 text-ink-muted">
                {t.name ?? '—'}{t.phone && <div className="font-mono text-xs">{t.phone}</div>}
              </td>
              <td className="p-3 text-xs">
                {t.conversationId ? (
                  <Link href={`/dashboard/conversations/${t.conversationId}`} className="text-teal-900 hover:underline">
                    View conversation
                  </Link>
                ) : t.callSid ? (
                  <span className="text-ink-muted">Voice call<div className="font-mono text-ink-muted">{t.callSid}</div></span>
                ) : (
                  <span className="text-ink-muted">—</span>
                )}
              </td>
              <td className="p-3"><PriorityBadge priority={t.priority} /></td>
              <td className="p-3">
                {canManage ? (
                  <TicketStatusSelect ticketId={t.id} currentStatus={t.status} action={updateStatus} />
                ) : (
                  <StatusBadge status={t.status} />
                )}
              </td>
              <td className="p-3 text-ink-muted text-xs">{t.createdAt.toLocaleString('en-ZA')}</td>
            </tr>
          ))}
          {tickets.length === 0 && (
            <tr><td colSpan={6} className="p-3 text-ink-muted">No tickets yet.</td></tr>
          )}
        </tbody>
      </table>
      </div>}
    </div>
  );
}

const PRIORITY_LABEL: Record<string, string> = { LOW: 'Low priority', NORMAL: 'Normal priority', HIGH: 'High priority', URGENT: 'Urgent' };

function PriorityBadge({ priority }: { priority: string }) {
  const styles: Record<string, string> = {
    LOW: 'bg-slate-100 text-ink-muted',
    NORMAL: 'bg-blue-100 text-blue-700',
    HIGH: 'bg-amber-100 text-amber-700',
    URGENT: 'bg-red-100 text-red-700',
  };
  return <span className={`text-xs px-2 py-1 rounded-full ${styles[priority] ?? ''}`}>{priority}</span>;
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    OPEN: 'bg-amber-100 text-amber-700',
    IN_PROGRESS: 'bg-blue-100 text-blue-700',
    RESOLVED: 'bg-green-100 text-green-700',
  };
  return <span className={`text-xs px-2 py-1 rounded-full ${styles[status] ?? ''}`}>{status.replace('_', ' ')}</span>;
}
