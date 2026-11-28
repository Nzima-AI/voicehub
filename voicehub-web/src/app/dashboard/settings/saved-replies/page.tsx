import { revalidatePath } from 'next/cache';
import { Trash } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { logActivity } from '@/lib/activity';

/** Reply templates staff insert when answering a handed-over conversation. */
export default async function SavedRepliesPage() {
  const ws = await getWorkspace();
  const replies = await db.savedReply.findMany({ where: { accountId: ws.accountId }, orderBy: { title: 'asc' } });

  async function save(formData: FormData) {
    'use server';
    const w = await getWorkspace();
    if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const title = String(formData.get('title') ?? '').trim().slice(0, 80);
    const body = String(formData.get('body') ?? '').trim();
    if (!title || !body) return;
    await db.savedReply.create({ data: { accountId: w.accountId, title, body } });
    await logActivity(w.accountId, w.email, 'saved_reply_saved', { title });
    revalidatePath('/dashboard/settings/saved-replies');
  }

  async function remove(formData: FormData) {
    'use server';
    const w = await getWorkspace();
    if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const id = String(formData.get('id'));
    const row = await db.savedReply.findFirst({ where: { id, accountId: w.accountId } });
    if (!row) return;
    await db.savedReply.delete({ where: { id } });
    await logActivity(w.accountId, w.email, 'saved_reply_deleted', { title: row.title });
    revalidatePath('/dashboard/settings/saved-replies');
  }

  return (
    <div className="max-w-3xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Saved replies</h1>
        <p className="page-lead">Answers your team sends often. Pick one under the reply box on any conversation and edit it before sending.</p>
      </div>

      {ws.can('AGENT_MANAGER') && (
        <form data-rise action={save} className="panel mb-6 space-y-4 p-5">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Name</span>
            <input name="title" required maxLength={80} placeholder="Refund on its way" className="w-full border px-3 py-2" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Reply</span>
            <textarea name="body" required rows={3} placeholder="Your refund has been approved and will show on your card within 5 to 7 working days." className="w-full border px-3 py-2" />
          </label>
          <button type="submit" className="btn-primary">Save reply</button>
        </form>
      )}

      <ul data-rise className="panel divide-y divide-line">
        {replies.map((r) => (
          <li key={r.id} className="flex items-start gap-4 px-5 py-4">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{r.title}</div>
              <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">{r.body}</p>
            </div>
            {ws.can('AGENT_MANAGER') && (
              <form action={remove}>
                <input type="hidden" name="id" value={r.id} />
                <button type="submit" className="rounded-lg p-1.5 text-ink-muted hover:bg-canvas hover:text-ink" aria-label={`Delete ${r.title}`}><Trash size={15} /></button>
              </form>
            )}
          </li>
        ))}
        {replies.length === 0 && <li className="px-5 py-8 text-center text-sm text-ink-muted">No saved replies yet.</li>}
      </ul>
    </div>
  );
}
