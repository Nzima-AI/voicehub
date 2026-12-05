import { Buildings } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { getTierConfig } from '@/lib/pricing';
import { becomeAgency } from './actions';
import { NewClientForm, OpenClient } from './AgencyForms';

export const dynamic = 'force-dynamic';

const STATUS = { TRIALING: 'Trial', ACTIVE: 'Active', PAST_DUE: 'Payment due', CANCELLED: 'Cancelled' } as Record<string, string>;

/** For agencies and resellers: every client workspace at a glance, with the numbers that need attention. */
export default async function AgencyPage() {
  const ws = await getWorkspace();
  const agency = await db.account.findUniqueOrThrow({ where: { id: ws.accountId }, select: { isAgency: true, name: true, parentAccount: { select: { name: true } } } });

  if (!agency.isAgency) {
    return (
      <div className="max-w-3xl">
        <div data-rise className="mb-6">
          <h1 className="page-title">Agency</h1>
          <p className="page-lead">Set up and run VoiceHub for your clients: create a workspace for each business, see all of them in one list, and jump into any of them.</p>
        </div>
        <section data-rise className="panel grid gap-3 p-5">
          {agency.parentAccount
            ? <p className="text-sm text-ink-muted">This workspace is managed by {agency.parentAccount.name}. Agency mode is turned on in the agency’s own workspace.</p>
            : ws.role === 'OWNER'
              ? <>
                  <p className="text-sm text-ink-soft">Turning on agency mode keeps this workspace as it is and adds a client list here. Each client gets its own workspace, agents, numbers and bill.</p>
                  <form action={becomeAgency}><button type="submit" className="btn-primary">Turn on agency mode</button></form>
                </>
              : <p className="text-sm text-ink-muted">Only an owner of this workspace can turn on agency mode.</p>}
        </section>
      </div>
    );
  }

  const since = new Date(Date.now() - 30 * 86_400_000);
  const clients = await db.account.findMany({
    where: { parentAccountId: ws.accountId },
    orderBy: { name: 'asc' },
    select: {
      id: true, name: true, createdAt: true, subscription: { select: { plan: true, status: true } },
      users: { where: { userId: ws.userId }, select: { id: true } },
      _count: { select: { agents: true, phoneNumbers: true } },
    },
  });
  const ids = clients.map((c) => c.id);
  const [chats, waiting, calls] = await Promise.all([
    db.conversation.groupBy({ by: ['accountId'], where: { accountId: { in: ids }, createdAt: { gte: since } }, _count: { _all: true } }),
    db.conversation.groupBy({ by: ['accountId'], where: { accountId: { in: ids }, status: 'HUMAN' }, _count: { _all: true } }),
    db.call.groupBy({ by: ['accountId'], where: { accountId: { in: ids }, createdAt: { gte: since } }, _count: { _all: true }, _sum: { durationMin: true } }),
  ]);
  const pick = <T extends { accountId: string }>(rows: T[], id: string) => rows.find((r) => r.accountId === id);
  const rows = clients.map((c) => ({
    ...c,
    chats: pick(chats, c.id)?._count._all ?? 0,
    waiting: pick(waiting, c.id)?._count._all ?? 0,
    calls: pick(calls, c.id)?._count._all ?? 0,
    minutes: Math.round(pick(calls, c.id)?._sum.durationMin ?? 0),
  }));
  const totals = rows.reduce((t, r) => ({ chats: t.chats + r.chats, calls: t.calls + r.calls, waiting: t.waiting + r.waiting }), { chats: 0, calls: 0, waiting: 0 });

  return (
    <div className="max-w-6xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Clients</h1>
        <p className="page-lead">Every business {agency.name} runs on VoiceHub. Figures cover the last 30 days.</p>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        {[['Clients', rows.length], ['Conversations', totals.chats], ['Calls', totals.calls], ['Waiting for a person', totals.waiting]].map(([label, value]) => (
          <div key={label} className="vh-metric panel p-5"><p className="text-sm text-ink-muted">{label}</p><strong className="mt-1 block text-3xl font-medium tracking-tight">{value}</strong></div>
        ))}
      </div>

      {ws.can('ADMIN') && (
        <section data-rise className="panel mb-6 p-5">
          <h2 className="panel-title mb-3">Add a client</h2>
          <NewClientForm />
        </section>
      )}

      <section data-rise className="panel overflow-hidden">
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Client</th><th>Plan</th><th className="text-right">Agents</th><th className="text-right">Numbers</th><th className="text-right">Chats</th><th className="text-right">Calls</th><th className="text-right">Minutes</th><th className="text-right">Waiting</th><th><span className="sr-only">Open</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium"><span className="inline-flex items-center gap-2"><Buildings size={16} className="text-ink-muted" />{r.name}</span></td>
                    <td>{getTierConfig(r.subscription?.plan ?? 'STARTER').label} · {STATUS[r.subscription?.status ?? 'TRIALING']}</td>
                    <td className="text-right tabular-nums">{r._count.agents}</td>
                    <td className="text-right tabular-nums">{r._count.phoneNumbers}</td>
                    <td className="text-right tabular-nums">{r.chats}</td>
                    <td className="text-right tabular-nums">{r.calls}</td>
                    <td className="text-right tabular-nums">{r.minutes}</td>
                    <td className="text-right tabular-nums">{r.waiting ? <span className="vh-wait" data-overdue="true">{r.waiting}</span> : 0}</td>
                    <td className="text-right">{r.users.length ? <OpenClient accountId={r.id} /> : <span className="text-xs text-ink-muted">Not a member</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-6 text-sm text-ink-muted">No clients yet. Add your first client above; you can build its agents straight away.</p>
        )}
      </section>
    </div>
  );
}
