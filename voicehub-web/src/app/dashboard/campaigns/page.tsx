import Link from 'next/link';
import { PhoneIncoming, PhoneOutgoing, Plus } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import LibraryCard from '@/components/insights/LibraryCard';
import { CAMPAIGN_STATUS } from '@/lib/campaigns';

export const dynamic = 'force-dynamic';

export default async function CampaignsPage() {
  const ws = await getWorkspace();
  const campaigns = await db.campaign.findMany({
    where: { accountId: ws.accountId },
    include: { agent: { select: { name: true } }, callerNumber: { select: { e164: true } }, _count: { select: { leads: true, calls: true } } },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });

  return (
    <div>
      <div data-rise className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Campaigns</h1>
          <p className="page-lead">Outbound: your agent calls a list. Inbound: a promotion’s number, with every call and result counted.</p>
        </div>
        {ws.can('AGENT_MANAGER') && <Link href="/dashboard/campaigns/new" className="btn-accent"><Plus size={16} />New campaign</Link>}
      </div>

      {campaigns.length ? (
        <div className="vh-library">
          {campaigns.map((c) => (
            <LibraryCard
              key={c.id}
              icon={c.type === 'INBOUND' ? PhoneIncoming : PhoneOutgoing}
              title={c.name}
              kind={`${c.type === 'INBOUND' ? 'Inbound' : 'Outbound'} · ${c.agent.name}`}
              description={c.type === 'INBOUND'
                ? `${c._count.calls} call${c._count.calls === 1 ? '' : 's'} to ${c.callerNumber.e164}${c.endsAt ? ` · until ${c.endsAt.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', timeZone: 'Africa/Johannesburg' })}` : ''}`
                : `${c._count.leads} lead${c._count.leads === 1 ? '' : 's'} · ${c._count.calls} call${c._count.calls === 1 ? '' : 's'} so far`}
              href={`/dashboard/campaigns/${c.id}`}
              highlight={c.status === 'RUNNING'}
              pill={<span className="vh-bcard-pill">{CAMPAIGN_STATUS[c.status]}</span>}
            />
          ))}
        </div>
      ) : (
        <div data-rise className="panel p-6 text-sm text-ink-soft">
          No campaigns yet. Start one to call a list of leads, or give a radio ad, flyer or sale its own number.
        </div>
      )}
    </div>
  );
}
