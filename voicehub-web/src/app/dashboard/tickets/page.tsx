import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import TicketStatusSelect from '@/components/TicketStatusSelect';
import { logActivity } from '@/lib/activity';

export default async function TicketsPage() {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;
  const canManage = hasRole(role, 'AGENT_MANAGER');

  const tickets = await db.supportTicket.findMany({
    where: { accountId },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });

  async function updateStatus(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');

    const ticketId = String(formData.get('ticketId'));
    const status = String(formData.get('status'));

    await db.supportTicket.updateMany({
      where: { id: ticketId, accountId }, // scoped — can't touch another tenant's ticket
      data: { status: status as any },
    });
    await logActivity(accountId, session?.user?.email ?? null, 'ticket_status_changed', { reason: status.toLowerCase() });
    revalidatePath('/dashboard/tickets');
  }

  return (
    <div>
      <h1 className="page-title mb-2">Support tickets</h1>
      <p className="text-sm text-ink-muted mb-6">
        Raised automatically by inbound agents using the <code className="rounded bg-white px-1 font-mono text-[13px]">create_ticket</code> or{' '}
        <code className="rounded bg-white px-1 font-mono text-[13px]">handoff_to_human</code> tools
        — enable it under a customer-service agent's Tools page, or start from the Customer Service template
        when creating a new agent.
      </p>

      <table className="data-table">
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
    </div>
  );
}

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
