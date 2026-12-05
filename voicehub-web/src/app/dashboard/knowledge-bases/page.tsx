import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { Plus } from '@phosphor-icons/react/dist/ssr';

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
        <h1 className="page-title">Knowledge bases</h1>
        <Link href="/dashboard/knowledge-bases/new" className="btn-accent"><Plus size={16} />
          New knowledge base
        </Link>
      </div>
      <p className="text-sm text-ink-muted mb-6">
        Attach one to an agent (under its Edit page) to give it reference material — FAQs, policies,
        pricing. Agents search it on demand mid-conversation and get a small baseline excerpt upfront.
      </p>

      <div className="space-y-3">
        {knowledgeBases.map((kb) => (
          <Link
            key={kb.id}
            href={`/dashboard/knowledge-bases/${kb.id}`}
            className="block panel p-4 transition hover:-translate-y-0.5 hover:shadow-lift"
          >
            <div className="flex items-center justify-between">
              <span className="panel-title">{kb.name}</span>
              <span className={`text-xs px-2 py-1 rounded-full ${kb.indexedAt ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                {kb.indexedAt ? `Indexed · ${kb._count.chunks} chunks` : 'Not indexed yet'}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-1">
              Used by {kb._count.agents} agent{kb._count.agents === 1 ? '' : 's'}
            </p>
          </Link>
        ))}
        {knowledgeBases.length === 0 && <p className="text-ink-muted text-sm">No knowledge bases yet.</p>}
      </div>
    </div>
  );
}
