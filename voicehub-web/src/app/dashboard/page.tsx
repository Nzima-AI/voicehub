import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import {
  ArrowRight, ArrowUpRight, ChartLineUp, PhoneCall, Robot, Sparkle, Trash, WhatsappLogo, Globe, Ticket, CheckCircle, Circle,
} from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { ChatTurn } from '@/lib/textChatEngine';
import { activityLabel, logActivity } from '@/lib/activity';
import { clearSample, hasSample } from '@/lib/sample';
import { CountUp } from '@/components/motion';
import TrafficChart from '@/components/insights/TrafficChart';
import { ChannelMix } from '@/components/insights/Breakdowns';
import { interactionSeries, rangeStart } from '@/lib/interactionSeries';
import { contactLabel, ChannelDot } from '@/components/ConversationStatusBadge';

const SA = 'Africa/Johannesburg';

export default async function DashboardOverviewPage() {
  const ws = await getWorkspace();
  const { accountId } = ws;
  const now = new Date();
  const monthDay = Number(now.toLocaleDateString('en-ZA', { day: 'numeric', timeZone: SA }));
  const monthStart = rangeStart(now, monthDay);
  const since30 = rangeStart(now, 30);

  const [agents, callsMonth, chatsMonth, calls30, chats30, waiting, urgentTickets, activity, sample, kbCount, numberCount] = await Promise.all([
    db.agent.findMany({ where: { accountId }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, channels: true, isActive: true, _count: { select: { calls: true } } } }),
    db.call.findMany({ where: { accountId, createdAt: { gte: monthStart } }, select: { escalated: true, durationMin: true, costBreakdown: true } }),
    db.conversation.findMany({ where: { accountId, createdAt: { gte: monthStart } }, select: { status: true, handedOffAt: true } }),
    db.call.findMany({ where: { accountId, createdAt: { gte: since30 } }, select: { createdAt: true } }),
    db.conversation.findMany({ where: { accountId, createdAt: { gte: since30 } }, select: { createdAt: true, channel: true } }),
    db.conversation.findMany({
      where: { accountId, status: 'HUMAN' }, orderBy: { handedOffAt: 'asc' }, take: 6,
      select: { id: true, channel: true, externalContactId: true, handoffReason: true, handedOffAt: true, turns: true },
    }),
    db.supportTicket.findMany({ where: { accountId, status: { not: 'RESOLVED' }, priority: { in: ['HIGH', 'URGENT'] } }, orderBy: { createdAt: 'desc' }, take: 3 }),
    db.auditLog.findMany({ where: { accountId }, orderBy: { createdAt: 'desc' }, take: 7 }),
    hasSample(accountId),
    db.knowledgeBase.count({ where: { accountId } }),
    db.phoneNumber.count({ where: { accountId } }),
  ]);

  const minutes = callsMonth.reduce((n, c) => n + (c.durationMin ?? 0), 0);
  const spend = callsMonth.reduce((n, c) => n + ((c.costBreakdown as any)?.total_cost_zar ?? 0), 0);
  const handled = callsMonth.filter((c) => !c.escalated).length + chatsMonth.filter((c) => !c.handedOffAt).length;
  const total = callsMonth.length + chatsMonth.length;
  const aiRate = total ? Math.round((handled / total) * 100) : null;

  const series = interactionSeries(since30, 30, calls30.map((call) => call.createdAt), chats30.map((chat) => chat.createdAt));
  const channels = [
    { label: 'Voice', total: calls30.length },
    { label: 'WhatsApp', total: chats30.filter((chat) => chat.channel === 'WHATSAPP').length },
    { label: 'Web chat', total: chats30.filter((chat) => chat.channel === 'WEBCHAT').length },
    { label: 'Email', total: chats30.filter((chat) => chat.channel === 'EMAIL').length },
  ].filter((c) => c.label !== 'Email' || c.total > 0);

  const dateLine = now.toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: SA });
  const empty = agents.length === 0;

  async function clearSampleAction() {
    'use server';
    const w = await getWorkspace();
    if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    await clearSample(w.accountId);
    await logActivity(w.accountId, w.email, 'sample_cleared');
    revalidatePath('/dashboard', 'layout');
  }

  return (
    <div className="space-y-6">
      <section data-rise data-tour="dash-hero" className="space-y-5">
        <header className="vh-page-heading vh-overview-heading">
          <div>
            <h1>Operations overview</h1>
            <p>{empty ? 'Set up your first agent or explore the sample workspace.' : dateLine}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/analytics" className="btn-ghost"><ChartLineUp size={16} />Analytics<ArrowUpRight size={14} /></Link>
            <Link href="/dashboard/agents/new" className="btn-primary"><Robot size={16} />New agent</Link>
          </div>
        </header>
        <div className="vh-metrics">
          <Figure label="Calls this month" value={callsMonth.length} hint={`${minutes.toFixed(0)} minutes on the line`} />
          <Figure label="Chats this month" value={chatsMonth.length} hint="WhatsApp and web chat" />
          <Figure label="Finished without a person" value={aiRate ?? 0} suffix="%" hint={aiRate === null ? 'No conversations yet' : `${handled} of ${total} this month`} />
          <Figure label="Spend this month" value={spend} prefix="R" decimals={2} hint="Call minutes, all agents" />
        </div>
        <div className="vh-analytics-grid">
          <TrafficChart days={series} />
          <section data-rise data-tour="needs-you" className="panel vh-live-queue">
            <div className="panel-head">
              <h2 className="panel-title">Waiting for a person</h2>
              <Link href="/dashboard/conversations?view=human" className="link text-sm">All conversations</Link>
            </div>
            <ul className="divide-y divide-line">
              {waiting.map((c) => {
                const turns = (c.turns as unknown as ChatTurn[]) ?? [];
                const last = [...turns].reverse().find((t) => t.role === 'user');
                return (
                  <li key={c.id}>
                    <Link href={`/dashboard/conversations/${c.id}`} className="group flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-canvas/60">
                      <ChannelDot channel={c.channel} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-sm font-medium">{contactLabel(c.channel, c.externalContactId)}</span>
                          <span className="shrink-0 text-xs text-ink-muted">{c.handedOffAt ? ago(c.handedOffAt) : ''}</span>
                        </div>
                        <div className="truncate text-sm text-ink-soft">{c.handoffReason ?? last?.text ?? 'Handed over'}</div>
                      </div>
                      <ArrowRight size={16} className="mt-1 text-ink-muted transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                );
              })}
              {urgentTickets.map((t) => (
                <li key={t.id}>
                  <Link href={t.conversationId ? `/dashboard/conversations/${t.conversationId}` : '/dashboard/tickets'} className="group flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-canvas/60">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600"><Ticket size={15} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm font-medium">{t.subject}</span>
                        <span className="shrink-0 text-xs text-ink-muted">{t.priority.toLowerCase()}</span>
                      </div>
                      <div className="truncate text-sm text-ink-soft">{t.name ?? t.phone ?? 'Ticket'}</div>
                    </div>
                  </Link>
                </li>
              ))}
              {waiting.length + urgentTickets.length === 0 && (
                <li className="flex items-center gap-3 px-5 py-8 text-sm text-ink-muted"><CheckCircle size={20} className="text-teal-700" />Nothing is waiting. Handovers and urgent tickets show up here.</li>
              )}
            </ul>
          </section>
        </div>
      </section>

      <section data-rise className="panel flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><Sparkle size={20} weight="duotone" /></span>
          <div>
            <div className="text-[15px] font-medium">Try VoiceHub in demo mode</div>
            <div className="text-sm text-ink-muted">Explore dummy calls, conversations, tickets and more in a read-only workspace.</div>
          </div>
        </div>
        <Link href="/dashboard/demo" className="btn-accent">Open demo mode<ArrowRight size={16} /></Link>
      </section>

      {sample && ws.can('AGENT_MANAGER') && (
        <form action={clearSampleAction} className="panel flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <p className="text-sm text-ink-muted">This workspace contains previously loaded sample data.</p>
          <button type="submit" className="btn-ghost"><Trash size={16} />Clear sample data</button>
        </form>
      )}

      <div className="vh-analytics-grid">
        <ChannelMix channels={channels} />

        <section data-rise className="panel">
          <div className="panel-head">
            <h2 className="panel-title">{empty ? 'Get your first agent live' : 'Agents'}</h2>
            <Link href="/dashboard/agents" className="link text-sm">Manage</Link>
          </div>
          {empty ? (
            <ol className="space-y-1 p-3">
              <Step done={false} href="/dashboard/agents/new" label="Create an agent from the customer service template" />
              <Step done={kbCount > 0} href="/dashboard/knowledge-bases/new" label="Add your FAQs and price list as a knowledge base" />
              <Step done={numberCount > 0} href="/dashboard/numbers" label="Buy a South African number or connect WhatsApp" />
              <Step done={false} href="/dashboard/conversations" label="Answer your first handover in Conversations" />
            </ol>
          ) : (
            <ul className="divide-y divide-line">
              {agents.map((a) => (
                <li key={a.id}>
                  <Link href={`/dashboard/agents/${a.id}`} className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-canvas/60">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-900"><Robot size={18} weight="duotone" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{a.name}</div>
                      <div className="flex items-center gap-1.5 text-xs text-ink-muted">
                        {a.channels.includes('VOICE') && <PhoneCall size={13} />}
                        {a.channels.includes('WHATSAPP') && <WhatsappLogo size={13} />}
                        {a.channels.includes('WEBCHAT') && <Globe size={13} />}
                        <span>{a._count.calls} call{a._count.calls === 1 ? '' : 's'}</span>
                      </div>
                    </div>
                    <span className={`chip ${a.isActive ? 'bg-teal-50 text-teal-900' : 'bg-canvas text-ink-muted'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${a.isActive ? 'bg-teal-700' : 'bg-ink-muted'}`} />{a.isActive ? 'Live' : 'Paused'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section data-rise className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Recent activity</h2>
          <Link href="/dashboard/activity" className="link text-sm">Activity log</Link>
        </div>
        <ul className="divide-y divide-line">
          {activity.map((a) => (
            <li key={a.id} className="flex items-baseline justify-between gap-4 px-5 py-3 text-sm">
              <span><span className="font-medium">{a.actorEmail ?? 'VoiceHub'}</span> <span className="text-ink-soft">{activityLabel(a.action).toLowerCase()}</span></span>
              <span className="shrink-0 text-xs text-ink-muted">{ago(a.createdAt)}</span>
            </li>
          ))}
          {activity.length === 0 && <li className="px-5 py-6 text-sm text-ink-muted">Handovers, replies and agent changes will be listed here.</li>}
        </ul>
      </section>
    </div>
  );
}

function Figure({ label, value, hint, prefix, suffix, decimals }: { label: string; value: number; hint: string; prefix?: string; suffix?: string; decimals?: number }) {
  return (
    <div className="vh-metric">
      <span>{label}</span>
      <strong><CountUp value={value} prefix={prefix} suffix={suffix} decimals={decimals} /></strong>
      <small>{hint}</small>
    </div>
  );
}

function Step({ done, href, label }: { done: boolean; href: string; label: string }) {
  return (
    <li>
      <Link href={href} className="group flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition-colors hover:bg-canvas">
        {done ? <CheckCircle size={20} weight="fill" className="text-teal-700" /> : <Circle size={20} className="text-ink-muted" />}
        <span className={done ? 'text-ink-muted line-through' : ''}>{label}</span>
        <ArrowRight size={14} className="ml-auto text-ink-muted transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}

function ago(d: Date) {
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
