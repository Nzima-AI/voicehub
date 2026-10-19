import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';

export default async function CampaignsListPage() {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;

  const campaigns = await db.campaign.findMany({
    where: { accountId },
    include: { agent: true, _count: { select: { leads: true } } },
    orderBy: { createdAt: 'desc' },
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-teal-900">Outbound campaigns</h1>
        <div className="flex gap-3">
          <Link href="/dashboard/settings/apollo" className="text-sm text-teal-700 font-medium self-center">
            Apollo settings
          </Link>
          <Link href="/dashboard/campaigns/new" className="bg-orange-500 text-white rounded-md px-4 py-2 text-sm font-medium">
            + New campaign
          </Link>
        </div>
      </div>

      <div className="space-y-3">
        {campaigns.map((c) => (
          <Link
            key={c.id}
            href={`/dashboard/campaigns/${c.id}`}
            className="block bg-white border border-slate-200 rounded-lg p-4 hover:border-teal-700"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="font-semibold text-teal-900">{c.name}</span>
                <span className="text-sm text-slate-400 ml-2">{c.agent.name} · {c._count.leads} leads</span>
              </div>
              <StatusBadge status={c.status} />
            </div>
          </Link>
        ))}
        {campaigns.length === 0 && <p className="text-slate-400 text-sm">No campaigns yet.</p>}
      </div>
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
