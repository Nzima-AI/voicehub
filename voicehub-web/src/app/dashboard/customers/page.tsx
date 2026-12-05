import { redirect } from 'next/navigation';
import { MagnifyingGlass } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { contactLabel, channelLabel, timeAgo } from '@/components/ConversationStatusBadge';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

/** Find a customer by number or email, or pick one of the latest. */
export default async function CustomersPage({ searchParams }: { searchParams: { q?: string } }) {
  const q = searchParams.q?.trim();
  if (q) redirect(`/dashboard/customers/${encodeURIComponent(q)}`);
  const ws = await getWorkspace();
  const recent = await db.conversation.findMany({
    where: { accountId: ws.accountId, channel: { in: ['WHATSAPP', 'EMAIL'] } },
    orderBy: { updatedAt: 'desc' }, take: 20,
    select: { id: true, channel: true, externalContactId: true, updatedAt: true },
  });
  const contactKey = (c: { channel: string; externalContactId: string }) => (c.channel === 'WHATSAPP' ? `+${c.externalContactId}` : c.externalContactId);

  return (
    <div className="max-w-3xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Customers</h1>
        <p className="page-lead">Everything with one customer in one place: calls, WhatsApp, email, tickets and leads, newest first.</p>
      </div>
      <form data-rise className="panel mb-6 flex flex-wrap items-end gap-3 p-5" action="/dashboard/customers">
        <label className="block min-w-[240px] flex-1">
          <span className="mb-1.5 block text-sm font-medium">Phone number or email</span>
          <input name="q" required placeholder="082 555 0199 or thandi@example.com" className="w-full border px-3 py-2" />
        </label>
        <button type="submit" className="btn-primary"><MagnifyingGlass size={15} />Show history</button>
      </form>
      <section data-rise className="panel overflow-hidden">
        <h2 className="panel-title p-5 pb-3">Recent customers</h2>
        <ul className="divide-y divide-line border-t border-line">
          {recent.map((c) => (
            <li key={c.id}>
              <Link href={`/dashboard/customers/${encodeURIComponent(contactKey(c))}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-canvas">
                <span className="font-medium">{contactLabel(c.channel, c.externalContactId)}</span>
                <span className="text-xs text-ink-muted">{channelLabel(c.channel)} · {timeAgo(c.updatedAt)}</span>
              </Link>
            </li>
          ))}
          {!recent.length && <li className="px-5 py-5 text-sm text-ink-muted">No WhatsApp or email customers yet.</li>}
        </ul>
      </section>
    </div>
  );
}
