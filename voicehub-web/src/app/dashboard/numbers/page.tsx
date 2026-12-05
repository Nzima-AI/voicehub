import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import { revalidatePath } from 'next/cache';
import NumberBuyer from '@/components/NumberBuyer';
import { isConfigured } from '@/lib/integrations';
import { overLimit } from '@/lib/plan';

export default async function NumbersPage() {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;
  const canManage = hasRole(role, 'AGENT_MANAGER');

  const [numbers, agents] = await Promise.all([
    db.phoneNumber.findMany({ where: { accountId }, include: { agent: true }, orderBy: { createdAt: 'desc' } }),
    db.agent.findMany({ where: { accountId, isActive: true }, orderBy: { name: 'asc' } }),
  ]);

  async function addNumber(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');

    const e164 = String(formData.get('e164') ?? '').trim();
    const label = String(formData.get('label') ?? '').trim() || null;
    const agentId = String(formData.get('agentId') ?? '') || null;

    if (!/^\+[1-9]\d{6,14}$/.test(e164)) {
      throw new Error('Number must be in E.164 format, e.g. +27871234567');
    }

    const limit = await overLimit(accountId, 'numbers');
    if (limit) throw new Error(limit);
    await db.phoneNumber.create({ data: { accountId, e164, label, agentId } });
    revalidatePath('/dashboard/numbers');
  }

  async function reassignNumber(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');

    const numberId = String(formData.get('numberId'));
    const agentId = String(formData.get('agentId') ?? '') || null;

    await db.phoneNumber.updateMany({
      where: { id: numberId, accountId }, // scoped to this account — can't reassign another tenant's number
      data: { agentId },
    });
    revalidatePath('/dashboard/numbers');
  }

  return (
    <div>
      <h1 className="page-title mb-2">Phone numbers</h1>
      <p className="text-sm text-ink-muted mb-6">
        Buy a number directly below — it's purchased through Twilio and its voice webhook is configured
        automatically, no console step needed. Already have a number elsewhere? Add it manually further down.
      </p>

      <table className="data-table mb-8">
        <thead>
          <tr>
            <th className="p-3">Number</th>
            <th className="p-3">Label</th>
            <th className="p-3">Agent</th>
            <th className="p-3"></th>
          </tr>
        </thead>
        <tbody>
          {numbers.map((n) => (
            <tr key={n.id} className="border-t border-line">
              <td className="p-3 font-mono">{n.e164}</td>
              <td className="p-3 text-ink-muted">{n.label ?? '—'}</td>
              <td className="p-3">
                {canManage ? (
                  <form action={reassignNumber} className="flex gap-2">
                    <input type="hidden" name="numberId" value={n.id} />
                    <select name="agentId" defaultValue={n.agentId ?? ''} className="border px-2 py-1 text-sm">
                      <option value="">Unassigned</option>
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                    <button type="submit" className="btn-ghost btn-sm">Save</button>
                  </form>
                ) : (
                  n.agent?.name ?? 'Unassigned'
                )}
              </td>
              <td className="p-3"></td>
            </tr>
          ))}
          {numbers.length === 0 && (
            <tr><td colSpan={4} className="p-3 text-ink-muted">No numbers added yet.</td></tr>
          )}
        </tbody>
      </table>

      {canManage && (
        <div className="mb-8">
          {!isConfigured('twilio') && (
            <p className="mb-3 text-sm text-ink-muted">
              Buying numbers opens once Twilio is connected (see <a href="/dashboard/settings/setup" className="underline underline-offset-4 hover:text-ink">Setup</a>). You can still add a number you already have below.
            </p>
          )}
          <NumberBuyer agents={agents.map((a) => ({ id: a.id, name: a.name }))} />
        </div>
      )}

      {canManage && (
        <>
          <h2 className="panel-title mb-3">Add a number manually</h2>
          <p className="text-xs text-ink-muted mb-3">
            For numbers already provisioned elsewhere — you'll still need to point that number's
            voice webhook at the Runtime's <code className="rounded bg-white px-1 font-mono text-[13px]">/voice/incoming</code> yourself.
          </p>
          <form action={addNumber} className="max-w-md panel p-5 space-y-4">
            <label className="block">
              <span className="block text-sm font-medium text-ink-soft mb-1">Number (E.164 format)</span>
              <input
                name="e164" required placeholder="+27871234567"
                className="w-full border px-3 py-2 font-mono"
              />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-ink-soft mb-1">Label (optional)</span>
              <input
                name="label" placeholder="e.g. Main support line"
                className="w-full border px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-ink-soft mb-1">Agent</span>
              <select name="agentId" className="w-full border px-3 py-2">
                <option value="">Unassigned</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn-primary">
              Add number
            </button>
          </form>
        </>
      )}
    </div>
  );
}
