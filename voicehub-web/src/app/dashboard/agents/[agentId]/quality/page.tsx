import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ArrowCounterClockwise, ArrowLeft, CheckCircle, Play, Trash, XCircle } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { logActivity } from '@/lib/activity';
import { generateChatReply } from '@/lib/textChatEngine';
import { restoreAgentVersion } from '@/lib/agentForm';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const FIELD_LABELS: Record<string, string> = {
  name: 'Name', systemPrompt: 'Instructions', firstMessage: 'Greeting', llmProvider: 'AI provider', llmModel: 'AI model',
  ttsVoiceId: 'Voice', channels: 'Channels', knowledgeBaseId: 'Knowledge base', escalation: 'Handover', tools: 'Tools',
  businessHoursEnabled: 'Business hours', businessHoursStart: 'Opening time', businessHoursEnd: 'Closing time',
  businessDays: 'Open days', afterHoursMessage: 'After-hours greeting', recordCalls: 'Call recording', language: 'Language', matchCustomerLanguage: 'Language matching',
};

/** The phrases a reply must contain: one per line, or separated by commas. */
const phrasesOf = (expected: string) => expected.split(/[\n,]/).map((p) => p.trim()).filter(Boolean);
const passes = (answer: string, expected: string) => phrasesOf(expected).every((p) => answer.toLowerCase().includes(p.toLowerCase()));
const when = (d: Date) => d.toLocaleString('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** The signed-in manager and the agent, checked against their workspace. */
async function managedAgent(agentId: string) {
  const w = await getWorkspace();
  if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
  const a = await db.agent.findFirst({ where: { id: agentId, accountId: w.accountId }, include: { knowledgeBase: { select: { rawContext: true } } } });
  if (!a) notFound();
  return { w, a };
}

/** Practice questions with the answers the agent must give, and every saved version of its settings. */
export default async function QualityPage({ params, searchParams }: { params: { agentId: string }; searchParams: { error?: string } }) {
  const ws = await getWorkspace();
  const agent = await db.agent.findFirst({ where: { id: params.agentId, accountId: ws.accountId } });
  if (!agent) notFound();
  const [tests, versions] = await Promise.all([
    db.agentTestCase.findMany({ where: { agentId: agent.id }, orderBy: { createdAt: 'asc' } }),
    db.agentVersion.findMany({ where: { agentId: agent.id }, orderBy: { version: 'desc' }, take: 30 }),
  ]);
  const path = `/dashboard/agents/${agent.id}/quality`;
  const canEdit = ws.can('AGENT_MANAGER');
  const ran = tests.filter((t) => t.lastRunAt);
  const passed = ran.filter((t) => t.lastPassed).length;

  async function addTest(formData: FormData) {
    'use server';
    const { a } = await managedAgent(params.agentId);
    const question = String(formData.get('question') ?? '').trim().slice(0, 500);
    const expected = String(formData.get('expected') ?? '').trim().slice(0, 500);
    if (!question || !expected) return;
    await db.agentTestCase.create({ data: { agentId: a.id, question, expected } });
    revalidatePath(path);
  }

  async function removeTest(formData: FormData) {
    'use server';
    const { a } = await managedAgent(params.agentId);
    await db.agentTestCase.deleteMany({ where: { id: String(formData.get('id')), agentId: a.id } });
    revalidatePath(path);
  }

  async function runTests() {
    'use server';
    const { w, a } = await managedAgent(params.agentId);
    const cases = await db.agentTestCase.findMany({ where: { agentId: a.id } });
    try {
      for (const test of cases) {
        // Tools are left out: a practice run must never book, message or open tickets for real.
        const answer = await generateChatReply({
          id: a.id, accountId: w.accountId, systemPrompt: a.systemPrompt, llmProvider: a.llmProvider, llmModel: a.llmModel,
          tools: [], knowledgeBaseId: a.knowledgeBaseId, knowledgeBaseContext: a.knowledgeBase?.rawContext ?? '',
          language: a.language, matchCustomerLanguage: a.matchCustomerLanguage,
        }, [], test.question);
        await db.agentTestCase.update({ where: { id: test.id }, data: { lastAnswer: answer, lastPassed: passes(answer, test.expected), lastRunAt: new Date() } });
      }
    } catch (err) {
      console.error('[quality] practice run failed:', err);
      redirect(`${path}?error=ai`);
    }
    await logActivity(w.accountId, w.email, 'agent_tests_run', { agent: a.name, count: cases.length });
    revalidatePath(path);
  }

  async function restore(formData: FormData) {
    'use server';
    const { w, a } = await managedAgent(params.agentId);
    const versionId = String(formData.get('versionId'));
    const v = await db.agentVersion.findFirst({ where: { id: versionId, agentId: a.id }, select: { version: true } });
    if (!v || !(await restoreAgentVersion(a.id, versionId, w.email))) return;
    await logActivity(w.accountId, w.email, 'agent_version_restored', { agent: a.name, version: v.version });
    revalidatePath(path);
    revalidatePath(`/dashboard/agents/${a.id}`);
  }

  const current = agent as unknown as Record<string, unknown>;
  const changedFrom = (snapshot: unknown) => {
    const s = snapshot as Record<string, unknown>;
    return Object.keys(FIELD_LABELS).filter((k) => k in s && JSON.stringify(s[k] ?? null) !== JSON.stringify(current[k] ?? null)).map((k) => FIELD_LABELS[k]);
  };

  return (
    <div className="max-w-4xl">
      <Link href={`/dashboard/agents/${agent.id}`} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft size={14} />{agent.name}</Link>
      <div data-rise className="mb-6 mt-3">
        <h1 className="page-title">Quality and history</h1>
        <p className="page-lead">Ask the agent the questions customers ask, check its answers before you change anything, and put back an earlier version if a change makes it worse.</p>
      </div>

      {searchParams.error === 'ai' && (
        <p role="alert" className="vh-plan-notice mb-5">The practice run couldn’t reach the AI. Check the AI key under Setup, then try again.</p>
      )}

      <section data-rise className="panel mb-6 overflow-hidden" aria-labelledby="tests-title">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-4">
          <div>
            <h2 id="tests-title" className="panel-title">Practice questions</h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              {ran.length ? `${passed} of ${ran.length} passed on the last run.` : 'A question passes when the answer contains every phrase you expect.'}
            </p>
          </div>
          {canEdit && tests.length > 0 && (
            <form action={runTests}><button type="submit" className="btn-primary"><Play size={15} weight="fill" />Run {tests.length} {tests.length === 1 ? 'question' : 'questions'}</button></form>
          )}
        </div>

        {canEdit && (
          <form key={tests.length} action={addTest} className="grid gap-3 border-t border-line p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Customer asks</span>
              <input name="question" required maxLength={500} placeholder="Do you deliver to Soweto?" className="w-full border px-3 py-2" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Answer must mention</span>
              <input name="expected" required maxLength={500} placeholder="Soweto, R60" className="w-full border px-3 py-2" />
            </label>
            <button type="submit" className="btn-ghost">Add question</button>
          </form>
        )}

        <ul className="divide-y divide-line border-t border-line">
          {tests.map((t) => (
            <li key={t.id} className="vh-test px-5 py-4">
              <div className="flex items-start gap-3">
                {t.lastRunAt
                  ? t.lastPassed
                    ? <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-teal-700" aria-label="Passed" />
                    : <XCircle size={18} weight="fill" className="mt-0.5 shrink-0 text-orange-500" aria-label="Failed" />
                  : <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-ink-muted/30" aria-label="Not run yet" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{t.question}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">Must mention: {phrasesOf(t.expected).join(' · ')}</p>
                  {t.lastAnswer && <p className="vh-test-answer mt-2 text-sm leading-relaxed text-ink-soft">{t.lastAnswer}</p>}
                </div>
                {t.lastRunAt && <span className="hidden shrink-0 text-xs text-ink-muted sm:inline">{when(t.lastRunAt)}</span>}
                {canEdit && (
                  <form action={removeTest}>
                    <input type="hidden" name="id" value={t.id} />
                    <button type="submit" className="rounded-lg p-1.5 text-ink-muted hover:bg-canvas hover:text-ink" aria-label={`Delete “${t.question}”`}><Trash size={15} /></button>
                  </form>
                )}
              </div>
            </li>
          ))}
          {!tests.length && <li className="px-5 py-6 text-sm text-ink-muted">No practice questions yet. Add the five questions customers ask most.</li>}
        </ul>
      </section>

      <section data-rise className="panel overflow-hidden" aria-labelledby="versions-title">
        <div className="p-5 pb-4">
          <h2 id="versions-title" className="panel-title">Version history</h2>
          <p className="mt-0.5 text-sm text-ink-muted">Every save is kept. Restoring saves the current settings first, so a restore can be undone too.</p>
        </div>
        <ol className="divide-y divide-line border-t border-line">
          {versions.map((v, i) => {
            const changed = changedFrom(v.snapshot);
            return (
              <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5">
                <span className="w-10 shrink-0 font-mono text-xs text-ink-muted">v{v.version}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm">{when(v.createdAt)}{v.savedBy ? <span className="text-ink-muted"> · {v.savedBy}</span> : null}</p>
                  <p className="text-xs text-ink-muted">{i === 0 && !changed.length ? 'Matches the agent now' : changed.length ? `Differs in: ${changed.join(', ')}` : 'Same as now'}</p>
                </div>
                {canEdit && changed.length > 0 && (
                  <form action={restore}>
                    <input type="hidden" name="versionId" value={v.id} />
                    <button type="submit" className="btn-ghost"><ArrowCounterClockwise size={14} />Restore</button>
                  </form>
                )}
              </li>
            );
          })}
          {!versions.length && <li className="px-5 py-6 text-sm text-ink-muted">Versions start with the next save of this agent.</li>}
        </ol>
      </section>
    </div>
  );
}
