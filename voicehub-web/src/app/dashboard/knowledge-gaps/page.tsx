import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { Question } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { logActivity } from '@/lib/activity';
import { indexKnowledgeBase } from '@/lib/knowledgeBase';
import TabLink from '@/components/TabLink';

export const dynamic = 'force-dynamic';

const VIEWS = { open: 'Waiting for an answer', done: 'Answered or dismissed' } as const;
const when = (d: Date) => d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });

/** Questions agents couldn't answer, most asked first, with a box to add the answer to the knowledge base. */
export default async function KnowledgeGapsPage({ searchParams }: { searchParams: { view?: string } }) {
  const ws = await getWorkspace();
  const view = searchParams.view === 'done' ? 'done' : 'open';
  const [gaps, openCount] = await Promise.all([
    db.knowledgeGap.findMany({
      where: { accountId: ws.accountId, status: view === 'open' ? 'OPEN' : { in: ['ANSWERED', 'DISMISSED'] } },
      include: { agent: { select: { id: true, name: true, knowledgeBaseId: true, knowledgeBase: { select: { name: true } } } } },
      orderBy: view === 'open' ? [{ count: 'desc' }, { lastAskedAt: 'desc' }] : [{ lastAskedAt: 'desc' }],
      take: 100,
    }),
    db.knowledgeGap.count({ where: { accountId: ws.accountId, status: 'OPEN' } }),
  ]);
  const canEdit = ws.can('AGENT_MANAGER');

  async function answer(formData: FormData) {
    'use server';
    const w = await getWorkspace();
    if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const gap = await db.knowledgeGap.findFirst({ where: { id: String(formData.get('id')), accountId: w.accountId }, include: { agent: true } });
    const text = String(formData.get('answer') ?? '').trim().slice(0, 2000);
    if (!gap || !text || !gap.agent.knowledgeBaseId) return;
    const kb = await db.knowledgeBase.findFirst({ where: { id: gap.agent.knowledgeBaseId, accountId: w.accountId } });
    if (!kb) return;
    await db.knowledgeBase.update({
      where: { id: kb.id },
      data: { rawContext: `${kb.rawContext.trimEnd()}\n\nQ: ${gap.question}\nA: ${text}`, indexedAt: null },
    });
    await db.knowledgeGap.update({ where: { id: gap.id }, data: { status: 'ANSWERED' } });
    try {
      await indexKnowledgeBase(kb.id);
    } catch (err) {
      console.error('[knowledge-gaps] re-indexing failed, keyword search covers it until retried:', err);
    }
    await logActivity(w.accountId, w.email, 'knowledge_gap_answered', { question: gap.question });
    revalidatePath('/dashboard/knowledge-gaps');
  }

  async function setStatus(formData: FormData) {
    'use server';
    const w = await getWorkspace();
    if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    const status = formData.get('status') === 'OPEN' ? 'OPEN' : 'DISMISSED';
    const gap = await db.knowledgeGap.findFirst({ where: { id: String(formData.get('id')), accountId: w.accountId } });
    if (!gap) return;
    await db.knowledgeGap.update({ where: { id: gap.id }, data: { status } });
    if (status === 'DISMISSED') await logActivity(w.accountId, w.email, 'knowledge_gap_dismissed', { question: gap.question });
    revalidatePath('/dashboard/knowledge-gaps');
  }

  return (
    <div className="max-w-4xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Unanswered questions</h1>
        <p className="page-lead">What customers asked that your agents couldn’t answer. Add the answer once and every agent using that knowledge base knows it from the next message.</p>
      </div>

      <nav className="vh-tabs mb-5" aria-label="Unanswered question views">
        {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((key) => (
          <TabLink key={key} href={key === 'open' ? '/dashboard/knowledge-gaps' : '/dashboard/knowledge-gaps?view=done'} active={view === key} count={key === 'open' ? openCount : undefined}>
            {VIEWS[key]}
          </TabLink>
        ))}
      </nav>

      <ul className="grid gap-3">
        {gaps.map((g) => (
          <li key={g.id} data-rise className="panel vh-gap p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <Question size={20} className="mt-0.5 shrink-0 text-orange-500" />
                <div className="min-w-0">
                  <p className="font-medium">{g.question}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Asked {g.count} {g.count === 1 ? 'time' : 'times'} · last {when(g.lastAskedAt)} · {g.agent.name}
                    {view === 'done' && ` · ${g.status === 'ANSWERED' ? 'answered' : 'dismissed'}`}
                  </p>
                </div>
              </div>
              {canEdit && (
                <form action={setStatus}>
                  <input type="hidden" name="id" value={g.id} />
                  <input type="hidden" name="status" value={view === 'open' ? 'DISMISSED' : 'OPEN'} />
                  <button type="submit" className="btn-ghost">{view === 'open' ? 'Dismiss' : 'Reopen'}</button>
                </form>
              )}
            </div>
            {canEdit && view === 'open' && (g.agent.knowledgeBaseId ? (
              <form action={answer} className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
                <input type="hidden" name="id" value={g.id} />
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium">Answer, added to “{g.agent.knowledgeBase?.name}”</span>
                  <textarea name="answer" required rows={2} maxLength={2000} className="w-full border px-3 py-2" placeholder="Write it the way you’d tell a customer." />
                </label>
                <button type="submit" className="btn-primary">Add answer</button>
              </form>
            ) : (
              <p className="mt-3 text-sm text-ink-muted">
                {g.agent.name} has no knowledge base. <Link href={`/dashboard/agents/${g.agent.id}`} className="underline underline-offset-4">Attach one</Link>, or add the answer to its instructions.
              </p>
            ))}
          </li>
        ))}
      </ul>
      {!gaps.length && (
        <p data-rise className="panel p-6 text-sm text-ink-muted">
          {view === 'open' ? 'Nothing waiting. When an agent can’t answer a question, it lands here.' : 'Nothing answered or dismissed yet.'}
        </p>
      )}
    </div>
  );
}
