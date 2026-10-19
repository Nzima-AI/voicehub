import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';

export default async function DashboardOverviewPage() {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;

  const [agentCount, recentCalls, usage] = await Promise.all([
    db.agent.count({ where: { accountId } }),
    db.call.findMany({
      where: { accountId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: { agent: true },
    }),
    db.billingUsage.findFirst({
      where: {
        accountId,
        periodStart: { lte: new Date() },
        periodEnd: { gte: new Date() },
      },
    }),
  ]);

  return (
    <div>
      <h1 className="text-2xl font-bold text-teal-900 mb-6">Overview</h1>

      <div className="grid grid-cols-3 gap-4 mb-10">
        <StatCard label="Active agents" value={String(agentCount)} />
        <StatCard label="Minutes this month" value={usage ? usage.minutesUsed.toFixed(1) : '0'} />
        <StatCard label="Spend this month (ZAR)" value={usage ? `R${usage.costZar.toFixed(2)}` : 'R0.00'} />
      </div>

      <h2 className="font-semibold text-teal-900 mb-3">Recent calls</h2>
      <table className="w-full text-sm bg-white rounded-lg overflow-hidden border border-slate-200">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">Agent</th>
            <th className="p-3">Duration</th>
            <th className="p-3">Escalated</th>
            <th className="p-3">Cost (ZAR)</th>
            <th className="p-3">When</th>
          </tr>
        </thead>
        <tbody>
          {recentCalls.map((call) => (
            <tr key={call.id} className="border-t border-slate-100">
              <td className="p-3">{call.agent.name}</td>
              <td className="p-3">{call.durationMin?.toFixed(1) ?? '—'} min</td>
              <td className="p-3">{call.escalated ? 'Yes' : 'No'}</td>
              <td className="p-3">
                {(call.costBreakdown as any)?.total_cost_zar?.toFixed(2) ?? '—'}
              </td>
              <td className="p-3 text-slate-500">{call.createdAt.toLocaleString('en-ZA')}</td>
            </tr>
          ))}
          {recentCalls.length === 0 && (
            <tr><td colSpan={5} className="p-3 text-slate-400">No calls yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-4">
      <div className="text-xs text-slate-500 mb-1">{label}</div>
      <div className="text-xl font-bold text-teal-900">{value}</div>
    </div>
  );
}
