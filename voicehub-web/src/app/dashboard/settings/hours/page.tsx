import { revalidatePath } from 'next/cache';
import { CalendarBlank, Trash } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { logActivity } from '@/lib/activity';
import { southAfricanHolidays } from '@/lib/businessHours';

export const dynamic = 'force-dynamic';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Writes the closed-day list, keeping only real dates and dropping ones more than a month gone. */
async function saveHolidays(change: (current: string[]) => string[]) {
  const w = await getWorkspace();
  if (!w.can('ADMIN')) throw new Error('Insufficient permissions.');
  const account = await db.account.findUnique({ where: { id: w.accountId }, select: { holidays: true } });
  const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const next = change(account?.holidays ?? []).filter((d) => DATE.test(d) && d >= cutoff);
  await db.account.update({ where: { id: w.accountId }, data: { holidays: Array.from(new Set(next)).sort() } });
  revalidatePath('/dashboard/settings/hours');
  return w;
}

const nice = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-ZA', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });

/** Workspace-wide closed days, how fast a waiting customer should get a person, and this person's email alerts. */
export default async function HoursPage() {
  const ws = await getWorkspace();
  const [account, me] = await Promise.all([
    db.account.findUnique({ where: { id: ws.accountId }, select: { holidays: true, handoverSlaMinutes: true } }),
    db.accountUser.findFirst({ where: { accountId: ws.accountId, userId: ws.userId }, select: { id: true, notifyEmail: true } }),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const holidays = [...(account?.holidays ?? [])].sort();
  const upcoming = holidays.filter((d) => d >= today);
  const year = Number(today.slice(0, 4));
  const names = new Map([...southAfricanHolidays(year), ...southAfricanHolidays(year + 1)].map((h) => [h.date, h.name]));
  const canEdit = ws.can('ADMIN');

  async function addHoliday(formData: FormData) {
    'use server';
    const date = String(formData.get('date') ?? '');
    if (!DATE.test(date)) return;
    const w = await saveHolidays((current) => [...current, date]);
    await logActivity(w.accountId, w.email, 'holiday_added', { date });
  }

  async function addPublicHolidays(formData: FormData) {
    'use server';
    const y = Number(formData.get('year'));
    if (!Number.isInteger(y) || y < 2000 || y > 2100) return;
    const w = await saveHolidays((current) => [...current, ...southAfricanHolidays(y).map((h) => h.date)]);
    await logActivity(w.accountId, w.email, 'holiday_added', { year: y, publicHolidays: true });
  }

  async function removeHoliday(formData: FormData) {
    'use server';
    const date = String(formData.get('date'));
    await saveHolidays((current) => current.filter((d) => d !== date));
  }

  async function saveSla(formData: FormData) {
    'use server';
    const w = await getWorkspace();
    if (!w.can('ADMIN')) throw new Error('Insufficient permissions.');
    const minutes = Math.round(Number(formData.get('sla')));
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) return;
    await db.account.update({ where: { id: w.accountId }, data: { handoverSlaMinutes: minutes } });
    await logActivity(w.accountId, w.email, 'sla_changed', { minutes });
    revalidatePath('/dashboard/settings/hours');
  }

  async function toggleEmail() {
    'use server';
    const w = await getWorkspace();
    const row = await db.accountUser.findFirst({ where: { accountId: w.accountId, userId: w.userId } });
    if (!row) return;
    await db.accountUser.update({ where: { id: row.id }, data: { notifyEmail: !row.notifyEmail } });
    revalidatePath('/dashboard/settings/hours');
  }

  return (
    <div className="max-w-3xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Hours and alerts</h1>
        <p className="page-lead">Days the whole business is closed, how quickly a waiting customer should hear from a person, and how you’re told. Each agent’s opening times are set on the agent.</p>
      </div>

      <section data-rise className="panel mb-6 p-5" aria-labelledby="sla-title">
        <h2 id="sla-title" className="panel-title">Response target</h2>
        <p className="mt-0.5 text-sm text-ink-muted">When a customer handed to a person has waited this long without a reply, managers get an alert and the thread is marked overdue.</p>
        <form action={saveSla} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Minutes</span>
            <input name="sla" type="number" min={1} max={1440} defaultValue={account?.handoverSlaMinutes ?? 15} disabled={!canEdit} className="w-28 border px-3 py-2 tabular-nums" />
          </label>
          {canEdit && <button type="submit" className="btn-ghost">Save target</button>}
        </form>
      </section>

      <section data-rise className="panel mb-6 overflow-hidden" aria-labelledby="holidays-title">
        <div className="p-5 pb-4">
          <h2 id="holidays-title" className="panel-title">Closed days</h2>
          <p className="mt-0.5 text-sm text-ink-muted">On these days agents with business hours treat the whole day as after hours: no live transfers, and handovers wait for the next open day.</p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap items-end gap-3 border-t border-line p-5">
            <form action={addHoliday} className="flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium">Date</span>
                <input name="date" type="date" required min={today} className="border px-3 py-2" />
              </label>
              <button type="submit" className="btn-ghost">Add day</button>
            </form>
            {[year, year + 1].map((y) => (
              <form key={y} action={addPublicHolidays}>
                <input type="hidden" name="year" value={y} />
                <button type="submit" className="btn-ghost"><CalendarBlank size={15} />Add SA public holidays {y}</button>
              </form>
            ))}
          </div>
        )}
        <ul className="divide-y divide-line border-t border-line">
          {upcoming.map((d) => (
            <li key={d} className="flex items-center gap-3 px-5 py-3">
              <span className="flex-1 text-sm">{nice(d)}{names.get(d) && <span className="text-ink-muted"> · {names.get(d)}</span>}</span>
              {canEdit && (
                <form action={removeHoliday}>
                  <input type="hidden" name="date" value={d} />
                  <button type="submit" className="rounded-lg p-1.5 text-ink-muted hover:bg-canvas hover:text-ink" aria-label={`Remove ${nice(d)}`}><Trash size={15} /></button>
                </form>
              )}
            </li>
          ))}
          {!upcoming.length && <li className="px-5 py-5 text-sm text-ink-muted">No closed days coming up.</li>}
        </ul>
      </section>

      <section data-rise className="panel p-5" aria-labelledby="alerts-title">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="alerts-title" className="panel-title">Your email alerts</h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              {me?.notifyEmail ?? true ? 'On. Handovers' : 'Off. Turn them on to get handovers'}, overdue customers{ws.can('ADMIN') ? ', usage and billing alerts' : ''} {me?.notifyEmail ?? true ? 'are emailed' : 'by email'} to {ws.email}. The bell in the top bar always shows them.
            </p>
          </div>
          <form action={toggleEmail}>
            <button type="submit" className="btn-ghost" aria-pressed={me?.notifyEmail ?? true}>{me?.notifyEmail ?? true ? 'Turn off emails' : 'Turn on emails'}</button>
          </form>
        </div>
      </section>
    </div>
  );
}
