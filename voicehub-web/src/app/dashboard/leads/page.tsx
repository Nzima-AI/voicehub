import Link from 'next/link';
import StageBoard from '@/components/insights/StageBoard';
import BoardCard from '@/components/insights/BoardCard';
import { PhoneCall, UserPlus } from '@phosphor-icons/react/dist/ssr';
import { getWorkspace } from '@/lib/workspace';
import { db } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { emitEvent } from '@/lib/webhooks';
import LeadStageSelect from '@/components/LeadStageSelect';

export default async function LeadsPage({ searchParams }: { searchParams: { view?: string } }) {
  const workspace = await getWorkspace();
  const { accountId } = workspace;
  const canManage = workspace.can('AGENT_MANAGER');

  const leads = await db.lead.findMany({
    where: { accountId },
    include: { call: { include: { agent: true } } },
    orderBy: { createdAt: 'desc' },
  });

  async function updateStage(formData: FormData) {
    'use server';
    const workspace = await getWorkspace();
    if (!workspace.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const { accountId } = workspace;

    const leadId = String(formData.get('leadId'));
    const stage = String(formData.get('stage'));

    await db.lead.updateMany({
      where: { id: leadId, accountId }, // scoped — can't touch another tenant's lead
      data: { stage },
    });
    await emitEvent(accountId, 'lead.updated', { lead_id: leadId, stage });
    revalidatePath('/dashboard/leads');
  }

  return (
    <div>
      <header className="vh-page-heading mb-5">
        <div><h1>Leads</h1><p>Track prospects by stage and review the notes your agents captured.</p></div>
        <nav className="flex gap-2" aria-label="View options">
          <Link href="/dashboard/leads" className={searchParams.view !== 'table' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}>Board</Link>
          <Link href="/dashboard/leads?view=table" className={searchParams.view === 'table' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}>Table</Link>
        </nav>
      </header>
      {searchParams.view !== 'table' ? <StageBoard columns={Array.from(new Set(['new', 'contacted', 'qualified', 'won', 'lost', ...leads.map((lead) => lead.stage)])).map((stage) => ({
        title: stage.charAt(0).toUpperCase() + stage.slice(1),
        cards: leads.filter((lead) => lead.stage === stage).map((lead) => ({
          id: lead.id, content: <BoardCard
            person={lead.name ?? lead.phone ?? 'Lead'}
            detail={[lead.name ? lead.phone : null, lead.call?.agent?.name].filter(Boolean).join(' · ')}
            icon={lead.call ? PhoneCall : UserPlus}
            title={lead.notes?.split(/(?<=[.!?])\s/)[0] || (lead.call ? 'Interested on a call' : 'New lead')}
            meta={`${lead.createdAt.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' })}${lead.call ? ' · from a call' : ''}`}
            href={lead.callId ? `/dashboard/calls/${lead.callId}` : null}
            phone={lead.phone}
            highlight={lead.stage === 'qualified'}
            status={canManage ? <LeadStageSelect leadId={lead.id} currentStage={lead.stage} action={updateStage} /> : undefined}
          />,
        })),
      }))} /> : <div className="overflow-x-auto">
      <table className="data-table min-w-[640px]">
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
      </div>}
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
