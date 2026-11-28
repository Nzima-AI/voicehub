import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import {
  ArrowRight, ChatsCircle, PhoneCall, Robot, Sparkle, Trash, WhatsappLogo, Globe, Ticket, CheckCircle, Circle,
} from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { ChatTurn } from '@/lib/textChatEngine';
import { activityLabel, logActivity } from '@/lib/activity';
import { clearSample, hasSample, loadSample } from '@/lib/sample';
import { CountUp, Bars } from '@/components/motion';
import { contactLabel, ChannelDot } from '@/components/ConversationStatusBadge';

// Loading the sample workspace writes a month of rows; give it room on Vercel.
export const maxDuration = 60;

const DAY = 86_400_000;
const SA = 'Africa/Johannesburg';

export default async function DashboardOverviewPage() {
  const ws = await getWorkspace();
  const { accountId } = ws;
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const since30 = new Date(now.getTime() - 29 * DAY);
  since30.setHours(0, 0, 0, 0);

  const [agents, callsMonth, chatsMonth, calls30, chats30, waiting, urgentTickets, activity, sample, kbCount, numberCount] = await Promise.all([
    db.agent.findMany({ where: { accountId }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, channels: true, isActive: true, _count: { select: { calls: true } } } }),
    db.call.findMany({ where: { accountId, createdAt: { gte: monthStart } }, select: { escalated: true, durationMin: true, costBreakdown: true } }),
    db.conversation.findMany({ where: { accountId, createdAt: { gte: monthStart } }, select: { status: true, handedOffAt: true } }),
    db.call.findMany({ where: { accountId, createdAt: { gte: since30 } }, select: { createdAt: true } }),
    db.conversation.findMany({ where: { accountId, createdAt: { gte: since30 } }, select: { createdAt: true } }),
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

  const days = Array.from({ length: 30 }, (_, i) => new Date(since30.getTime() + i * DAY));
  const key = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: SA });
  const perDay = new Map<string, number>();
  for (const c of [...calls30, ...chats30]) perDay.set(key(c.createdAt), (perDay.get(key(c.createdAt)) ?? 0) + 1);
  const series = days.map((d) => perDay.get(key(d)) ?? 0);
  const seriesLabels = days.map((d) => d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', timeZone: SA }));

  const hour = Number(now.toLocaleString('en-ZA', { hour: '2-digit', hour12: false, timeZone: SA }));
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = (ws.name || ws.email || '').split(/[ @]/)[0];
  const dateLine = now.toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: SA });
  const empty = agents.length === 0;

  async function loadSampleAction() {
    'use server';
    const w = await getWorkspace();
    if (!w.can('AGENT_MANAGER')) throw new Error('Insufficient permissions.');
    await loadSample(w.accountId);
    await logActivity(w.accountId, w.email, 'sample_loaded');
    revalidatePath('/dashboard', 'layout');
  }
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
      <section data-rise data-tour="dash-hero" className="relative overflow-hidden rounded-[24px] bg-teal-950 px-6 pb-6 pt-7 text-white sm:px-9 sm:pb-8 sm:pt-9">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-32 h-80 w-80 rounded-full bg-orange-500/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-40 left-1/3 h-80 w-[36rem] rounded-full bg-teal-700/40 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[13px] text-orange-500"><span className="h-px w-6 bg-orange-500/60" aria-hidden />{dateLine}</p>
            <h1 className="mt-3 text-[clamp(2.25rem,4.4vw,3.6rem)] font-normal leading-[1.02] tracking-[-0.04em]">{greeting}{firstName ? `, ${firstName}` : ''}</h1>
            <p className="mt-3 max-w-[52ch] text-[15px] text-white/65">
              {waiting.length
                ? `${waiting.length} conversation${waiting.length === 1 ? '' : 's'} waiting for a person${urgentTickets.length ? ` and ${urgentTickets.length} urgent ticket${urgentTickets.length === 1 ? '' : 's'}` : ''}.`
                : empty ? 'Build your first agent, or load the sample workspace to see VoiceHub with a month of calls and chats.'
                : 'Nobody is waiting for a person. Your agents are handling everything that comes in.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/agents/new" className="btn h-10 border border-white/15 text-white/85 hover:-translate-y-px hover:bg-white/10"><Robot size={16} />New agent</Link>
            <Link href="/dashboard/conversations?view=human" className="btn h-10 bg-white text-teal-950 hover:-translate-y-px hover:bg-orange-50"><ChatsCircle size={16} />Open conversations</Link>
          </div>
        </div>

        <div className="relative mt-10 grid grid-cols-2 gap-x-6 gap-y-8 border-t border-white/10 pt-7 lg:grid-cols-4">
          <Figure label="Calls this month" value={callsMonth.length} hint={`${minutes.toFixed(0)} minutes on the line`} />
          <Figure label="Chats this month" value={chatsMonth.length} hint="WhatsApp and web chat" />
          <Figure label="Finished without a person" value={aiRate ?? 0} suffix="%" hint={aiRate === null ? 'No conversations yet' : `${handled} of ${total} this month`} />
          <Figure label="Spend this month" value={spend} prefix="R" decimals={2} hint="Call minutes, all agents" />
        </div>

        <div className="relative mt-8 border-t border-white/10 pt-5">
          <div className="mb-2 flex items-center justify-between text-xs text-white/50">
            <span>Calls and chats per day, last 30 days</span>
            <span className="tabular-nums">{series.reduce((a, b) => a + b, 0)}</span>
          </div>
          <Bars data={series} labels={seriesLabels} height={52} tone="dark" />
        </div>
      </section>

      {(empty || sample) && (
        <section data-rise className="panel flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><Sparkle size={20} weight="duotone" /></span>
            <div>
              <div className="text-[15px] font-medium">{sample ? 'You are looking at sample data' : 'Try VoiceHub with sample data'}</div>
              <div className="text-sm text-ink-muted">
                {sample ? 'Two agents, a month of calls, chats waiting for a person, tickets and leads. Clear it before you go live.' : 'Loads two agents, a month of calls and chats, tickets and leads, all marked as samples.'}
              </div>
            </div>
          </div>
          {ws.can('AGENT_MANAGER') && (
            <form action={sample ? clearSampleAction : loadSampleAction}>
              <button type="submit" className={sample ? 'btn-ghost' : 'btn-accent'}>
                {sample ? <><Trash size={16} />Clear sample data</> : <><Sparkle size={16} />Load sample workspace</>}
              </button>
            </form>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_1fr]">
        <section data-rise data-tour="needs-you" className="panel">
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
    <div>
      <div className="text-[13px] text-white/55">{label}</div>
      <div className="mt-1 text-[34px] font-normal leading-none tracking-[-0.03em]"><CountUp value={value} prefix={prefix} suffix={suffix} decimals={decimals} /></div>
      <div className="mt-2 text-[13px] text-white/45">{hint}</div>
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
