import { DownloadSimple } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { RETENTION_CHOICES } from '@/lib/privacy';
import { setRetention } from './actions';
import EraseForm from './EraseForm';

export const dynamic = 'force-dynamic';

const label = (days: number) => (days % 365 === 0 ? `${days / 365} ${days === 365 ? 'year' : 'years'}` : `${days} days`);

/** POPIA tools: how long records are kept, customer access and deletion requests, and the activity log. */
export default async function PrivacyPage() {
  const ws = await getWorkspace();
  const account = await db.account.findUnique({ where: { id: ws.accountId }, select: { retentionDays: true } });
  const isAdmin = ws.can('ADMIN');

  return (
    <div className="max-w-3xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Privacy and data</h1>
        <p className="page-lead">Keep customer records only as long as you need them, and answer a customer who asks what you hold about them or asks you to delete it.</p>
      </div>

      {!isAdmin && <p role="status" className="vh-plan-notice mb-5">Only an owner or admin can change these settings.</p>}

      <section data-rise className="panel mb-6 p-5" aria-labelledby="retention-title">
        <h2 id="retention-title" className="panel-title">How long to keep calls and chats</h2>
        <p className="mt-0.5 text-sm text-ink-muted">Calls (with transcripts and recordings) and conversations older than this are deleted automatically. Threads waiting for a person are never removed. Tickets and leads stay until you delete them.</p>
        <form action={setRetention} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Keep for</span>
            <select name="days" defaultValue={account?.retentionDays ?? 'keep'} disabled={!isAdmin} className="border px-3 py-2">
              {RETENTION_CHOICES.map((d) => <option key={d} value={d}>{label(d)}</option>)}
              <option value="keep">Until I delete them</option>
            </select>
          </label>
          {isAdmin && <button type="submit" className="btn-ghost">Save</button>}
        </form>
      </section>

      {isAdmin && (
        <>
          <section data-rise className="panel mb-6 p-5" aria-labelledby="access-title">
            <h2 id="access-title" className="panel-title">A customer asks what you hold</h2>
            <p className="mt-0.5 text-sm text-ink-muted">Downloads every conversation, call transcript, lead and ticket for one number as a file you can send them.</p>
            <form action="/api/privacy/export" method="GET" className="mt-4 flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium">Phone or WhatsApp number</span>
                <input name="contact" required inputMode="tel" placeholder="082 555 0199" className="w-56 border px-3 py-2" />
              </label>
              <button type="submit" className="btn-ghost"><DownloadSimple size={15} />Download their data</button>
            </form>
          </section>

          <section data-rise className="panel mb-6 p-5" aria-labelledby="erase-title">
            <h2 id="erase-title" className="panel-title">A customer asks you to delete their data</h2>
            <p className="mb-4 mt-0.5 text-sm text-ink-muted">Removes their conversations, calls, recordings, leads and tickets for good. The activity log notes that a deletion happened, without the number.</p>
            <EraseForm />
          </section>

          <section data-rise className="panel flex flex-wrap items-center justify-between gap-4 p-5" aria-labelledby="audit-title">
            <div>
              <h2 id="audit-title" className="panel-title">Activity log</h2>
              <p className="mt-0.5 text-sm text-ink-muted">Who changed what and when, as a spreadsheet, for an audit or your records.</p>
            </div>
            <a href="/api/account/audit-export" className="btn-ghost"><DownloadSimple size={15} />Download CSV</a>
          </section>
        </>
      )}
    </div>
  );
}
