import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import { revalidatePath } from 'next/cache';
import LeadStageSelect from '@/components/LeadStageSelect';

export default async function LeadsPage() {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;
  const canManage = hasRole(role, 'AGENT_MANAGER');

  const leads = await db.lead.findMany({
    where: { accountId },
    include: { call: { include: { agent: true } } },
    orderBy: { createdAt: 'desc' },
  });

  async function updateStage(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');

    const leadId = String(formData.get('leadId'));
    const stage = String(formData.get('stage'));

    await db.lead.updateMany({
      where: { id: leadId, accountId }, // scoped — can't touch another tenant's lead
      data: { stage },
    });
    revalidatePath('/dashboard/leads');
  }

  return (
    <div>
      <h1 className="page-title mb-2">Leads</h1>
      <p className="text-sm text-ink-muted mb-6">
        Saved automatically by any agent using the <code className="rounded bg-white px-1 font-mono text-[13px]">create_lead</code> tool
        — enabled by default on the Sales/Outbound agent template, or add it under any agent's Tools page.
      </p>

      <table className="data-table">
        <thead>
          <tr>
            <th className="p-3">Name</th>
            <th className="p-3">Phone</th>
            <th className="p-3">Notes</th>
            <th className="p-3">Source agent</th>
            <th className="p-3">Stage</th>
            <th className="p-3">Created</th>
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => (
            <tr key={lead.id} className="border-t border-line">
              <td className="p-3">{lead.name ?? '—'}</td>
              <td className="p-3 font-mono">{lead.phone ?? '—'}</td>
              <td className="p-3 text-ink-muted max-w-xs truncate">{lead.notes ?? '—'}</td>
              <td className="p-3 text-ink-muted">{lead.call?.agent?.name ?? '—'}</td>
              <td className="p-3">
                {canManage ? (
                  <LeadStageSelect leadId={lead.id} currentStage={lead.stage} action={updateStage} />
                ) : (
                  <StageBadge stage={lead.stage} />
                )}
              </td>
              <td className="p-3 text-ink-muted text-xs">{lead.createdAt.toLocaleString('en-ZA')}</td>
            </tr>
          ))}
          {leads.length === 0 && (
            <tr><td colSpan={6} className="p-3 text-ink-muted">No leads yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function StageBadge({ stage }: { stage: string }) {
  const styles: Record<string, string> = {
    new: 'bg-slate-100 text-ink-muted',
    contacted: 'bg-blue-100 text-blue-700',
    qualified: 'bg-amber-100 text-amber-700',
    won: 'bg-green-100 text-green-700',
    lost: 'bg-red-100 text-red-700',
  };
  return <span className={`text-xs px-2 py-1 rounded-full ${styles[stage] ?? ''}`}>{stage}</span>;
}
