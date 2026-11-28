import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { activityLabel } from '@/lib/activity';

/** The account's audit trail: handovers, replies, closed threads and agent changes. */
export default async function ActivityPage() {
  const { accountId } = await getWorkspace();
  const rows = await db.auditLog.findMany({ where: { accountId }, orderBy: { createdAt: 'desc' }, take: 200 });

  // Grouped by day in South African time.
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const day = r.createdAt.toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Johannesburg' });
    groups.set(day, [...(groups.get(day) ?? []), r]);
  }

  return (
    <div className="max-w-3xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Activity</h1>
        <p className="page-lead">Every handover, staff reply, closed conversation and agent change in this workspace, newest first.</p>
      </div>
      <div data-tour="activity" className="space-y-6">
        {[...groups.entries()].map(([day, items]) => (
          <section data-rise key={day}>
            <h2 className="mb-2 text-[13px] font-medium text-ink-muted">{day}</h2>
            <ol className="panel divide-y divide-line">
              {items.map((r) => {
                const meta = (r.metadata ?? {}) as Record<string, unknown>;
                const detail = [meta.agentName, meta.contact, meta.reason, meta.keyword, meta.title].filter(Boolean).join(' · ');
                return (
                  <li key={r.id} className="flex items-start gap-3 px-5 py-3.5">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-orange-500" aria-hidden />
                    <div className="min-w-0 flex-1 text-sm">
                      <div><span className="font-medium">{r.actorEmail ?? 'VoiceHub'}</span> <span className="text-ink-soft">{activityLabel(r.action).toLowerCase()}</span></div>
                      {detail && <div className="truncate text-xs text-ink-muted">{String(detail)}</div>}
                    </div>
                    <time className="shrink-0 text-xs tabular-nums text-ink-muted">{r.createdAt.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Johannesburg' })}</time>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
        {rows.length === 0 && <div data-rise className="panel px-5 py-10 text-center text-sm text-ink-muted">Nothing yet. Handovers, replies and agent changes are recorded here as they happen.</div>}
      </div>
    </div>
  );
}
