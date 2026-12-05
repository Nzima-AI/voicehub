import Link from 'next/link';
import { ArrowLeft, ArrowUpRight } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { featureAllowed } from '@/lib/plan';
import { DEFAULT_OUTCOMES } from '@/lib/campaigns';
import CampaignForm from '../CampaignForm';

export const dynamic = 'force-dynamic';

export default async function NewCampaignPage({ searchParams }: { searchParams: { type?: string } }) {
  const ws = await getWorkspace();
  if (!ws.can('AGENT_MANAGER')) return <p className="text-ink-soft">Only managers, admins and owners can create campaigns.</p>;
  const [agents, numbers, apollo, outboundAllowed] = await Promise.all([
    db.agent.findMany({ where: { accountId: ws.accountId, isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    db.phoneNumber.findMany({ where: { accountId: ws.accountId }, orderBy: { createdAt: 'asc' } }),
    db.apolloConnection.findUnique({ where: { accountId: ws.accountId }, select: { id: true } }),
    featureAllowed(ws.accountId, 'campaigns'),
  ]);

  return (
    <div className="max-w-4xl">
      <Link href="/dashboard/campaigns" className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft size={14} />Campaigns</Link>
      <div data-rise className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">New campaign</h1>
          <p className="page-lead">Call a list of people, or give a promotion its own number and measure what it brings in.</p>
        </div>
        {apollo && outboundAllowed && <Link href="/dashboard/campaigns/new/apollo" className="btn-ghost btn-sm">Find leads in Apollo<ArrowUpRight size={14} /></Link>}
      </div>
      {!agents.length || !numbers.length ? (
        <div data-rise className="panel p-5 text-sm text-ink-soft">
          A campaign needs an active agent and a phone number first.{' '}
          <Link href={agents.length ? '/dashboard/numbers' : '/dashboard/agents/new'} className="underline underline-offset-4">{agents.length ? 'Add a number' : 'Create an agent'}</Link>
        </div>
      ) : (
        <div data-rise className="panel p-5 md:p-6">
          <CampaignForm
            agents={agents}
            numbers={numbers.map((n) => ({ id: n.id, label: n.label ? `${n.label} · ${n.e164}` : n.e164 }))}
            outboundAllowed={outboundAllowed}
            defaults={{
              type: searchParams.type === 'inbound' || !outboundAllowed ? 'INBOUND' : 'OUTBOUND',
              name: '', agentId: agents[0].id, numberId: numbers[0].id, script: '', firstMessage: '', voicemailMessage: '',
              outcomes: DEFAULT_OUTCOMES, concurrent: 2, attempts: 3, retryHours: 4, days: [1, 2, 3, 4, 5],
              windowStart: '09:00', windowEnd: '17:00', startsAt: '', endsAt: '',
            }}
          />
        </div>
      )}
    </div>
  );
}
