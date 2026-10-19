import { notFound, redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import { indexKnowledgeBase } from '@/lib/knowledgeBase';

export default async function EditKnowledgeBasePage({ params }: { params: { kbId: string } }) {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;
  const canManage = hasRole(role, 'AGENT_MANAGER');

  const kb = await db.knowledgeBase.findFirst({
    where: { id: params.kbId, accountId },
    include: { _count: { select: { chunks: true, agents: true } } },
  });
  if (!kb) notFound();

  async function updateKnowledgeBase(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');

    const name = String(formData.get('name') ?? '').trim();
    const rawContext = String(formData.get('rawContext') ?? '').trim();
    if (!name || !rawContext) throw new Error('Name and content are both required.');

    await db.knowledgeBase.update({ where: { id: params.kbId }, data: { name, rawContext, indexedAt: null } });

    try {
      await indexKnowledgeBase(params.kbId);
    } catch (err) {
      console.error('[knowledge-bases] Re-indexing failed — falling back to keyword search until retried:', err);
    }

    redirect(`/dashboard/knowledge-bases/${params.kbId}?saved=1`);
  }

  async function deleteKnowledgeBase() {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');
    await db.knowledgeBase.delete({ where: { id: params.kbId } }); // cascades to KnowledgeChunk; agents just lose the reference (knowledgeBaseId -> null isn't enforced here, but the relation is optional)
    redirect('/dashboard/knowledge-bases');
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-2xl font-bold text-teal-900">{kb.name}</h1>
        <span className={`text-xs px-2 py-1 rounded-full ${kb.indexedAt ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
          {kb.indexedAt ? `Indexed · ${kb._count.chunks} chunks` : 'Not indexed — using keyword fallback'}
        </span>
      </div>
      <p className="text-xs text-slate-400 mb-6">Used by {kb._count.agents} agent{kb._count.agents === 1 ? '' : 's'}</p>

      {canManage ? (
        <>
          <form action={updateKnowledgeBase} className="space-y-4 max-w-2xl bg-white border border-slate-200 rounded-lg p-6 mb-4">
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Name</span>
              <input name="name" required defaultValue={kb.name} className="w-full border border-slate-300 rounded-md px-3 py-2" />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Content</span>
              <textarea
                name="rawContext" required rows={16} defaultValue={kb.rawContext}
                className="w-full border border-slate-300 rounded-md px-3 py-2 font-mono text-sm"
              />
            </label>
            <p className="text-xs text-slate-400">Saving re-indexes automatically — this can take a few seconds for longer content.</p>
            <button type="submit" className="bg-teal-900 text-white rounded-md px-5 py-2 font-medium">
              Save and re-index
            </button>
          </form>

          <form action={deleteKnowledgeBase}>
            <button type="submit" className="text-sm text-red-600">Delete this knowledge base</button>
          </form>
        </>
      ) : (
        <div className="max-w-2xl bg-white border border-slate-200 rounded-lg p-6 whitespace-pre-wrap text-sm">
          {kb.rawContext}
        </div>
      )}
    </div>
  );
}
