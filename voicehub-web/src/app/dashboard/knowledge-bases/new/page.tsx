import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import { indexKnowledgeBase } from '@/lib/knowledgeBase';

export default async function NewKnowledgeBasePage() {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;

  if (!hasRole(role, 'AGENT_MANAGER')) {
    return <p className="text-red-600">You don't have permission to create knowledge bases on this account.</p>;
  }

  async function createKnowledgeBase(formData: FormData) {
    'use server';
    if (!hasRole(role, 'AGENT_MANAGER')) throw new Error('Insufficient permissions.');

    const name = String(formData.get('name') ?? '').trim();
    const rawContext = String(formData.get('rawContext') ?? '').trim();
    if (!name || !rawContext) throw new Error('Name and content are both required.');

    const kb = await db.knowledgeBase.create({ data: { accountId, name, rawContext } });

    // Best-effort — a missing OPENAI_API_KEY or a transient embeddings API
    // failure shouldn't block saving the knowledge base itself; it just
    // stays un-indexed and every retrieval falls back to keyword search
    // until someone re-saves once the key is configured (see the edit page).
    try {
      await indexKnowledgeBase(kb.id);
    } catch (err) {
      console.error('[knowledge-bases] Indexing failed on create — falling back to keyword search until retried:', err);
    }

    redirect(`/dashboard/knowledge-bases/${kb.id}`);
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-teal-900 mb-6">New knowledge base</h1>
      <form action={createKnowledgeBase} className="space-y-4 max-w-2xl bg-white border border-slate-200 rounded-lg p-6">
        <label className="block">
          <span className="block text-sm font-medium text-slate-700 mb-1">Name</span>
          <input name="name" required className="w-full border border-slate-300 rounded-md px-3 py-2" placeholder="e.g. Support FAQ" />
        </label>
        <label className="block">
          <span className="block text-sm font-medium text-slate-700 mb-1">Content</span>
          <textarea
            name="rawContext" required rows={16}
            className="w-full border border-slate-300 rounded-md px-3 py-2 font-mono text-sm"
            placeholder={'Paste your FAQ, policies, pricing, or any reference material here.\n\nSeparate distinct topics with a blank line — that\'s how this gets split into searchable chunks.'}
          />
        </label>
        <button type="submit" className="bg-teal-900 text-white rounded-md px-5 py-2 font-medium">
          Save and index
        </button>
      </form>
    </div>
  );
}
