import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import { revalidatePath } from 'next/cache';

export default async function CampaignDetailPage({ params }: { params: { campaignId: string } }) {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;
  const canManage = hasRole(role, 'AGENT_MANAGER');

  const campaign = await db.campaign.findFirst({
    where: { id: params.campaignId, accountId },
    include: { agent: true, callerNumber: true, leads: { orderBy: { createdAt: 'asc' } } },
  });
  if (!campaign) notFound();

  const counts = campaign.leads.reduce<Record<string, number>>((acc, l) => {
    acc[l.status] = (acc[l.status] ?? 0) + 1;
    return acc;
  }, {});

  const stats = await computeCampaignStats(campaign.leads);

  async function setStatus(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');

    const nextStatus = String(formData.get('status'));
    const current = await db.campaign.findFirst({ where: { id: params.campaignId, accountId } });
    if (!current) return;

    if (nextStatus === 'RUNNING' && !current.consentAcknowledged) {
      throw new Error('Consent acknowledgement is missing on this campaign — recreate it with the checkbox confirmed.');
    }

    await db.campaign.update({ where: { id: params.campaignId }, data: { status: nextStatus as any } });
    revalidatePath(`/dashboard/campaigns/${params.campaignId}`);
  }

  async function markDnc(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');

    const leadId = String(formData.get('leadId'));
    const lead = await db.campaignLead.findUnique({ where: { id: leadId } });
    if (!lead) return;

    await db.doNotContact.upsert({
      where: { accountId_phone: { accountId, phone: lead.phone } },
      create: { accountId, phone: lead.phone, reason: 'Manually marked from campaign' },
      update: {},
    });
    await db.campaignLead.update({ where: { id: leadId }, data: { status: 'DO_NOT_CONTACT' } });
    revalidatePath(`/dashboard/campaigns/${params.campaignId}`);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-2xl font-bold text-teal-900">{campaign.name}</h1>
        <StatusBadge status={campaign.status} />
      </div>
      <p className="text-sm text-slate-500 mb-2">
        {campaign.agent.name} · calling from {campaign.callerNumber.e164} · up to{' '}
        {campaign.maxConcurrentCalls} concurrent · {campaign.callWindowStart}–{campaign.callWindowEnd} SA time
      </p>
      <p className="text-xs text-slate-400 mb-6">
        {campaign.consentAcknowledged
          ? `Consent acknowledged by ${campaign.consentAcknowledgedBy ?? 'unknown'} on ${campaign.consentAcknowledgedAt?.toLocaleString('en-ZA') ?? '—'} — audit record only, not a legal review.`
          : 'No consent acknowledgement on record for this campaign.'}
      </p>

      {canManage && (
        <div className="flex gap-3 mb-6">
          {campaign.status !== 'RUNNING' && campaign.status !== 'COMPLETED' && (
            <form action={setStatus}>
              <input type="hidden" name="status" value="RUNNING" />
              <button type="submit" className="bg-green-600 text-white rounded-md px-4 py-2 text-sm font-medium">
                {campaign.status === 'DRAFT' ? 'Start campaign' : 'Resume'}
              </button>
            </form>
          )}
          {campaign.status === 'RUNNING' && (
            <form action={setStatus}>
              <input type="hidden" name="status" value="PAUSED" />
              <button type="submit" className="bg-amber-500 text-white rounded-md px-4 py-2 text-sm font-medium">
                Pause
              </button>
            </form>
          )}
          {campaign.status !== 'COMPLETED' && (
            <form action={setStatus}>
              <input type="hidden" name="status" value="COMPLETED" />
              <button type="submit" className="bg-slate-200 text-slate-700 rounded-md px-4 py-2 text-sm font-medium">
                Mark complete
              </button>
            </form>
          )}
        </div>
      )}

      <div className="grid grid-cols-4 gap-4 mb-6">
        <StatCard label="Contact rate" value={`${stats.contactRatePct}%`} sub={`${stats.completedCount}/${campaign.leads.length} reached`} />
        <StatCard label="Avg. attempts to reach" value={stats.avgAttemptsToReach ?? '—'} />
        <StatCard label="Total call cost" value={`R${stats.totalCostZar.toFixed(2)}`} />
        <StatCard label="Do-not-contact opt-outs" value={String(counts.DO_NOT_CONTACT ?? 0)} />
      </div>

      <div className="flex gap-4 text-sm text-slate-500 mb-4">
        {Object.entries(counts).map(([status, count]) => (
          <span key={status}>{status}: <strong className="text-teal-900">{count}</strong></span>
        ))}
      </div>

      <table className="w-full text-sm bg-white rounded-lg overflow-hidden border border-slate-200">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">Name</th>
            <th className="p-3">Company</th>
            <th className="p-3">Phone</th>
            <th className="p-3">Status</th>
            <th className="p-3">Attempts</th>
            <th className="p-3"></th>
          </tr>
        </thead>
        <tbody>
          {campaign.leads.map((lead) => (
            <tr key={lead.id} className="border-t border-slate-100">
              <td className="p-3">{lead.name ?? '—'}</td>
              <td className="p-3 text-slate-500">{lead.company ?? '—'}</td>
              <td className="p-3 font-mono">{lead.phone}</td>
              <td className="p-3"><LeadStatusBadge status={lead.status} /></td>
              <td className="p-3">{lead.attempts}</td>
              <td className="p-3">
                {canManage && lead.status !== 'DO_NOT_CONTACT' && (
                  <form action={markDnc}>
                    <input type="hidden" name="leadId" value={lead.id} />
                    <button type="submit" className="text-xs text-red-500">Mark DNC</button>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    DRAFT: 'bg-slate-100 text-slate-500',
    RUNNING: 'bg-green-100 text-green-700',
    PAUSED: 'bg-amber-100 text-amber-700',
    COMPLETED: 'bg-blue-100 text-blue-700',
  };
  return <span className={`text-xs px-2 py-1 rounded-full ${styles[status] ?? ''}`}>{status}</span>;
}

function LeadStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    PENDING: 'bg-slate-100 text-slate-500',
    QUEUED: 'bg-slate-100 text-slate-500',
    CALLING: 'bg-blue-100 text-blue-700',
    COMPLETED: 'bg-green-100 text-green-700',
    NO_ANSWER: 'bg-amber-100 text-amber-700',
    FAILED: 'bg-red-100 text-red-700',
    DO_NOT_CONTACT: 'bg-red-100 text-red-700',
  };
  return <span className={`text-xs px-2 py-1 rounded-full ${styles[status] ?? ''}`}>{status.replace('_', ' ')}</span>;
}

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="text-xs text-slate-500 mb-1">{label}</div>
      <div className="text-xl font-bold text-teal-900">{value}</div>
      {sub && <div className="text-xs text-slate-400 mt-1">{sub}</div>}
    </div>
  );
}

/**
 * Rolls up campaign performance from its leads + the Call records their
 * callSids link to. Kept as a plain function here rather than a shared lib
 * since it's only ever needed on this one page right now.
 */
async function computeCampaignStats(leads: { status: string; attempts: number; callSid: string | null }[]) {
  const completedLeads = leads.filter((l) => l.status === 'COMPLETED');
  const contactRatePct = leads.length ? Math.round((completedLeads.length / leads.length) * 100) : 0;

  const avgAttemptsToReach = completedLeads.length
    ? (completedLeads.reduce((sum, l) => sum + l.attempts, 0) / completedLeads.length).toFixed(1)
    : null;

  const callSids = leads.map((l) => l.callSid).filter((sid): sid is string => Boolean(sid));
  const calls = callSids.length
    ? await db.call.findMany({ where: { callSid: { in: callSids } }, select: { costBreakdown: true } })
    : [];

  const totalCostZar = calls.reduce((sum, c) => sum + ((c.costBreakdown as any)?.total_cost_zar ?? 0), 0);

  return { contactRatePct, completedCount: completedLeads.length, avgAttemptsToReach, totalCostZar };
}
