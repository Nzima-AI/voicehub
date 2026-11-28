import Link from 'next/link';
import { notFound } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ArrowLeft, Trash } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { logActivity } from '@/lib/activity';

/** Keyword auto-replies for WhatsApp and web chat: an exact keyword gets its answer at once, day or night. */
export default async function KeywordsPage({ params }: { params: { agentId: string } }) {
  const ws = await getWorkspace();
  const agent = await db.agent.findFirst({ where: { id: params.agentId, accountId: ws.accountId }, select: { id: true, name: true } });
  if (!agent) notFound();
  const replies = await db.keywordReply.findMany({ where: { agentId: agent.id }, orderBy: { keyword: 'asc' } });
  const path = `/dashboard/agents/${agent.id}/keywords`;

  async function save(formData: FormData) {
    'use server';
    const w = await getWorkspace();
    if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const keyword = String(formData.get('keyword') ?? '').trim().replace(/[^\p{L}\p{N} ]/gu, '').toUpperCase().slice(0, 32);
    const reply = String(formData.get('reply') ?? '').trim();
    if (!keyword || !reply) return;
    const owned = await db.agent.findFirst({ where: { id: params.agentId, accountId: w.accountId }, select: { id: true } });
    if (!owned) notFound();
    await db.keywordReply.upsert({
      where: { agentId_keyword: { agentId: owned.id, keyword } },
      create: { accountId: w.accountId, agentId: owned.id, keyword, reply },
      update: { reply },
    });
    await logActivity(w.accountId, w.email, 'keyword_reply_saved', { keyword });
    revalidatePath(path);
  }

  async function remove(formData: FormData) {
    'use server';
    const w = await getWorkspace();
    if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const id = String(formData.get('id'));
    const row = await db.keywordReply.findFirst({ where: { id, accountId: w.accountId } });
    if (!row) return;
    await db.keywordReply.delete({ where: { id } });
    await logActivity(w.accountId, w.email, 'keyword_reply_deleted', { keyword: row.keyword });
    revalidatePath(path);
  }

  return (
    <div className="max-w-3xl">
      <Link href={`/dashboard/agents/${agent.id}`} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft size={14} />{agent.name}</Link>
      <div data-rise className="mb-6 mt-3">
        <h1 className="page-title">Keyword auto-replies</h1>
        <p className="page-lead">When a WhatsApp or web chat message is just the keyword, such as HOURS or DELIVERY, the customer gets your answer at once, without the AI.</p>
      </div>

      {ws.can('AGENT_MANAGER') && (
        <form data-rise action={save} className="panel mb-6 grid gap-4 p-5 sm:grid-cols-[180px_1fr_auto] sm:items-end">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Keyword</span>
            <input name="keyword" required maxLength={32} placeholder="HOURS" className="w-full border px-3 py-2 font-mono uppercase" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Reply</span>
            <input name="reply" required placeholder="Monday to Friday 08:00 to 17:00, Saturday 08:00 to 13:00." className="w-full border px-3 py-2" />
          </label>
          <button type="submit" className="btn-primary">Save keyword</button>
        </form>
      )}

      <ul data-rise className="panel divide-y divide-line">
        {replies.map((r) => (
          <li key={r.id} className="flex items-start gap-4 px-5 py-4">
            <span className="mt-0.5 rounded-md bg-teal-50 px-2 py-0.5 font-mono text-[13px] text-teal-900">{r.keyword}</span>
            <p className="flex-1 text-sm leading-relaxed text-ink-soft">{r.reply}</p>
            <span className="shrink-0 text-xs tabular-nums text-ink-muted">{r.hits} sent</span>
            {ws.can('AGENT_MANAGER') && (
              <form action={remove}>
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className="rounded-lg p-1.5 text-ink-muted hover:bg-canvas hover:text-ink" aria-label={`Delete ${r.keyword}`}><Trash size={15} /></button>
              </form>
            )}
          </li>
        ))}
        {replies.length === 0 && <li className="px-5 py-8 text-center text-sm text-ink-muted">No keywords yet. Common ones: HOURS, PRICE, DELIVERY, ADDRESS.</li>}
      </ul>
    </div>
  );
}
