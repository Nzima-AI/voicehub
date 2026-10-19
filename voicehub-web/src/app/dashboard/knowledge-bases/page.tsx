import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';

export default async function KnowledgeBasesPage() {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;

  const knowledgeBases = await db.knowledgeBase.findMany({
    where: { accountId },
    include: { _count: { select: { agents: true, chunks: true } } },
    orderBy: { createdAt: 'desc' },
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-teal-900">Knowledge bases</h1>
        <Link href="/dashboard/knowledge-bases/new" className="bg-orange-500 text-white rounded-md px-4 py-2 text-sm font-medium">
          + New knowledge base
        </Link>
      </div>
      <p className="text-sm text-slate-500 mb-6">
        Attach one to an agent (under its Edit page) to give it reference material — FAQs, policies,
        pricing. Agents search it on demand mid-conversation and get a small baseline excerpt upfront.
      </p>

      <div className="space-y-3">
        {knowledgeBases.map((kb) => (
          <Link
            key={kb.id}
            href={`/dashboard/knowledge-bases/${kb.id}`}
            className="block bg-white border border-slate-200 rounded-lg p-4 hover:border-teal-700"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-teal-900">{kb.name}</span>
              <span className={`text-xs px-2 py-1 rounded-full ${kb.indexedAt ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                {kb.indexedAt ? `Indexed · ${kb._count.chunks} chunks` : 'Not indexed yet'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Used by {kb._count.agents} agent{kb._count.agents === 1 ? '' : 's'}
            </p>
          </Link>
        ))}
        {knowledgeBases.length === 0 && <p className="text-slate-400 text-sm">No knowledge bases yet.</p>}
      </div>
    </div>
  );
}
