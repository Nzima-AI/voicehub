import Link from 'next/link';
import { Plus, Robot, PhoneCall, WhatsappLogo, Globe, Wrench, Code, ChatText } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';

export default async function AgentsListPage() {
  const { accountId } = await getWorkspace();

  const agents = await db.agent.findMany({
    where: { accountId },
    include: { phoneNumbers: true, knowledgeBase: { select: { name: true } }, _count: { select: { calls: true, conversations: true, keywordReplies: true } } },
    orderBy: { createdAt: 'desc' },
  });

  return (
    <div>
      <div data-rise className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Agents</h1>
          <p className="page-lead">Each agent has its own prompt, voice, knowledge and tools, and can answer calls, WhatsApp and web chat.</p>
        </div>
        <Link href="/dashboard/agents/new" className="btn-accent"><Plus size={16} />New agent</Link>
      </div>

      <div data-tour="agents" className="grid gap-4 md:grid-cols-2">
        {agents.map((agent) => (
          <article data-rise key={agent.id} className="panel flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-900"><Robot size={20} weight="duotone" /></span>
              <div className="min-w-0 flex-1">
                <Link href={`/dashboard/agents/${agent.id}`} className="block truncate text-[16px] font-medium hover:text-teal-700">{agent.name}</Link>
                <div className="mt-1 flex items-center gap-2 text-ink-muted">
                  {agent.channels.includes('VOICE') && <PhoneCall size={14} aria-label="Voice" />}
                  {agent.channels.includes('WHATSAPP') && <WhatsappLogo size={14} aria-label="WhatsApp" />}
                  {agent.channels.includes('WEBCHAT') && <Globe size={14} aria-label="Web chat" />}
                  <span className="text-xs">{agent.knowledgeBase ? agent.knowledgeBase.name : 'No knowledge base'}</span>
                </div>
              </div>
              <span className={`chip ${agent.isActive ? 'bg-teal-50 text-teal-900' : 'bg-canvas text-ink-muted'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${agent.isActive ? 'bg-teal-700' : 'bg-ink-muted'}`} />{agent.isActive ? 'Live' : 'Paused'}
              </span>
            </div>
            <p className="mt-4 line-clamp-2 text-sm leading-relaxed text-ink-soft">{agent.systemPrompt}</p>
            <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4 text-sm">
              <div><dt className="text-xs text-ink-muted">Calls</dt><dd className="tabular-nums">{agent._count.calls}</dd></div>
              <div><dt className="text-xs text-ink-muted">Chats</dt><dd className="tabular-nums">{agent._count.conversations}</dd></div>
              <div><dt className="text-xs text-ink-muted">Numbers</dt><dd className="tabular-nums">{agent.phoneNumbers.length}</dd></div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/dashboard/agents/${agent.id}`} className="btn-ghost btn-sm">Edit</Link>
              <Link href={`/dashboard/agents/${agent.id}/tools`} className="btn-ghost btn-sm"><Wrench size={14} />Tools</Link>
              <Link href={`/dashboard/agents/${agent.id}/keywords`} className="btn-ghost btn-sm"><ChatText size={14} />Keywords{agent._count.keywordReplies ? ` · ${agent._count.keywordReplies}` : ''}</Link>
              <Link href={`/dashboard/agents/${agent.id}/widget`} className="btn-ghost btn-sm"><Code size={14} />Widget</Link>
            </div>
          </article>
        ))}
        {agents.length === 0 && (
          <div data-rise className="panel col-span-full px-5 py-10 text-center text-sm text-ink-muted">
            No agents yet. Create one from the customer service template, or load the sample workspace from the overview.
          </div>
        )}
      </div>
    </div>
  );
}
