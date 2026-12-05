'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUpRight, ChatsCircle, Copy, EnvelopeSimple, Globe, MagnifyingGlass, Pause, PhoneCall, Play, WarningCircle, WhatsappLogo } from '@phosphor-icons/react';

export interface Interaction {
  id: string | number;
  customer: string;
  date: string;
  channel: 'WhatsApp' | 'Web chat' | 'Voice' | 'Email';
  status: string;
  agent: string;
  turns: { speaker: 'Customer' | 'Agent' | 'Team'; text: string }[];
  reason?: string | null;
  href?: string;
  facts?: { label: string; value: string }[];
  /** When it happened (ISO), for the Today / Yesterday groups in the list. */
  at?: string;
  /** Who on the team has it, if anyone ("You" for the viewer). */
  assignee?: string | null;
  /** When the customer's unanswered message arrived, while a person has the thread. */
  waitingSince?: string | null;
  slaMinutes?: number;
}

const icons = { WhatsApp: WhatsappLogo, 'Web chat': Globe, Voice: PhoneCall, Email: EnvelopeSimple };
const REPLAY_STEP_MS = 1600;

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
// A fine waveform per turn: more bars for longer turns, heights steady per text.
// The whole track holds about 220 bars, so long transcripts still fit.
const turnBars = (text: string, turns: number) => {
  const count = Math.max(6, Math.min(Math.floor(220 / Math.max(1, turns)), Math.round(text.length / 1.4)));
  return Array.from({ length: count }, (_, i) => 22 + ((text.charCodeAt(i % text.length) * 7 + i * 13) % 74));
};
/** "Waiting 12 min", past the workspace's response target counts as overdue. Ticks each minute. */
function WaitingChip({ since, slaMinutes = 15 }: { since: string; slaMinutes?: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const minutes = Math.max(0, Math.floor((now - new Date(since).getTime()) / 60_000));
  const label = minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return <span className="vh-wait" data-overdue={minutes >= slaMinutes} title={`Customer has waited ${label}. Target: ${slaMinutes} min.`}>Waiting {label}</span>;
}
/** "Today", "Yesterday" or "3 December", in South African time. */
const SAST = 'Africa/Johannesburg';
const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: SAST });
function dayLabel(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const today = dayKey(new Date());
  const yesterday = dayKey(new Date(Date.now() - 86_400_000));
  const key = dayKey(d);
  return key === today ? 'Today' : key === yesterday ? 'Yesterday' : d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', timeZone: SAST });
}
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', timeZone: SAST });

const needsAttention = (record: Interaction) => Boolean(record.reason) || record.status === 'Transferred' || record.status === 'Needs a person';

export default function InteractionDesk({ records, kind, initialSelection }: { records: Interaction[]; initialSelection?: Interaction['id']; kind: 'Conversations' | 'Calls' }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [selection, setSelection] = useState(initialSelection);
  const [copyResult, setCopyResult] = useState<{ id: Interaction['id']; message: string }>();
  const [limit, setLimit] = useState(12);
  const [inspected, setInspected] = useState<{ id: Interaction['id']; index: number }>();
  const [replaying, setReplaying] = useState(false);
  const [detail, setDetail] = useState(initialSelection !== undefined);
  const backButton = useRef<HTMLButtonElement>(null);
  const selectedButton = useRef<HTMLButtonElement>(null);
  const focusOnChange = useRef(false);
  useEffect(() => {
    if (!focusOnChange.current) return;
    (detail ? backButton.current : selectedButton.current)?.focus({ preventScroll: true });
    focusOnChange.current = false;
  }, [detail]);
  const statuses = Array.from(new Set(records.map((record) => record.status)));
  const query = search.trim().toLowerCase();
  const filtered = records.filter((record) =>
    (!status || record.status === status) && (!query || [record.customer, record.agent, record.channel, ...record.turns.map((turn) => turn.text)].some((text) => text.toLowerCase().includes(query)))
  );
  const active = filtered.find((record) => record.id === selection) ?? filtered[0];
  const Channel = active ? icons[active.channel] : ChatsCircle;
  const threadBody = useRef<HTMLDivElement>(null);
  const turnList = useRef<HTMLOListElement>(null);
  const activeTurn = inspected && inspected.id === active?.id ? inspected.index : undefined;

  function inspectTurn(id: Interaction['id'], index: number) {
    setInspected({ id, index });
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    turnList.current?.children[index]?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'instant' : 'smooth' });
  }

  useEffect(() => {
    if (threadBody.current) threadBody.current.scrollTop = 0;
    setReplaying(false);
  }, [active?.id]);

  // Replay walks the transcript turn by turn, so a call reads the way it happened.
  useEffect(() => {
    if (!replaying || !active) return;
    const next = activeTurn === undefined ? 0 : activeTurn + 1;
    if (next >= active.turns.length) { setReplaying(false); return; }
    const timer = window.setTimeout(() => inspectTurn(active.id, next), activeTurn === undefined ? 0 : REPLAY_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [replaying, activeTurn, active]);

  async function copyTranscript(record: Interaction) {
    try {
      await navigator.clipboard.writeText(record.turns.map((turn) => {
        const speaker = turn.speaker === 'Agent' ? record.agent : turn.speaker;
        return `${speaker}: ${turn.text}`;
      }).join('\n\n'));
      setCopyResult({ id: record.id, message: 'Transcript copied' });
    } catch {
      setCopyResult({ id: record.id, message: 'Could not copy. Select the transcript text to copy it.' });
    }
  }

  const facts = active ? [
    { label: 'Agent', value: active.agent },
    ...(active.facts ?? []).filter((fact) => fact.label !== 'Agent'),
    { label: 'Turns', value: String(active.turns.length) },
  ] : [];

  return (
    <section className="vh-desk" aria-label={kind}>
      <article className={`vh-review ${detail && active ? 'flex' : 'hidden md:flex'}`} aria-label="Transcript viewer">
        {active ? <>
          <header className="vh-review-head">
            <button type="button" ref={backButton} className="vh-history-back md:hidden" onClick={() => { focusOnChange.current = true; setDetail(false); }}>
              <ArrowLeft size={15} />Back to history
            </button>
            <div className="vh-review-top">
              <div className="vh-review-id">
                <span className="vh-initials vh-initials--lg vh-initials--dark">
                  {initials(active.customer)}
                  <span className="vh-initials-badge"><Channel size={11} weight="fill" /></span>
                </span>
                <div className="min-w-0">
                  <h2>{active.customer}</h2>
                  <p>{active.channel} <span aria-hidden="true">·</span> {active.date}</p>
                </div>
              </div>
              <div className="vh-review-actions">
                <span className="vh-pill" data-attention={needsAttention(active)}><span aria-hidden="true" />{active.status}</span>
                {active.waitingSince && <WaitingChip since={active.waitingSince} slaMinutes={active.slaMinutes} />}
                {active.assignee && <span className="vh-assignee">With {active.assignee}</span>}
                {active.turns.length > 0 && <button type="button" className="vh-glass-btn" onClick={() => copyTranscript(active)}><Copy size={15} />Copy transcript</button>}
                {active.href && <Link href={active.href} className="vh-glass-btn vh-glass-btn--accent">{kind === 'Calls' ? 'Call details' : 'Open conversation'}<ArrowUpRight size={14} /></Link>}
              </div>
            </div>

            <dl className="vh-review-facts">
              {facts.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}
            </dl>

            {active.turns.length > 1 && <div className="vh-timeline">
              <div className="vh-timeline-top">
                <span className="vh-timeline-label">Timeline</span>
                <div className="vh-timeline-legend">{Array.from(new Set(active.turns.map((turn) => turn.speaker))).map((speaker) => (
                  <span key={speaker} data-speaker={speaker.toLowerCase()}><i aria-hidden="true" />{speaker === 'Agent' ? active.agent : speaker === 'Team' ? 'Your team' : speaker}</span>
                ))}</div>
                <button type="button" className="vh-replay" aria-pressed={replaying}
                  onClick={() => { if (replaying) setReplaying(false); else { setInspected(undefined); setReplaying(true); } }}>
                  {replaying ? <Pause size={12} weight="fill" /> : <Play size={12} weight="fill" />}{replaying ? 'Pause' : 'Replay'}
                </button>
              </div>
              <div className="vh-wavetrack" role="group" aria-label="Jump to transcript turn" data-focus={activeTurn !== undefined}>
                {active.turns.map((turn, index) => {
                  const bars = turnBars(turn.text, active.turns.length);
                  return <button type="button" key={index} data-speaker={turn.speaker.toLowerCase()}
                    data-past={activeTurn !== undefined && index < activeTurn}
                    aria-label={`Turn ${index + 1}, ${turn.speaker.toLowerCase()}`}
                    aria-pressed={activeTurn === index} onClick={() => { setReplaying(false); inspectTurn(active.id, index); }}
                    style={{ flexGrow: bars.length }}>
                    {bars.map((height, i) => <i key={i} style={{ height: `${height}%`, '--i': i } as React.CSSProperties} />)}
                  </button>;
                })}
              </div>
            </div>}
          </header>

          <div className="vh-review-body" ref={threadBody}>
            {active.reason && <div className="vh-handoff">
              <WarningCircle size={18} weight="fill" aria-hidden="true" />
              <div><strong>Handover reason</strong><p>{active.reason}</p></div>
            </div>}
            <ol className="vh-chat" aria-label="Transcript" ref={turnList}>
              {active.turns.map((turn, index) => (
                <li key={index} className="vh-bubble-row" data-speaker={turn.speaker.toLowerCase()} data-inspected={activeTurn === index}
                  data-dim={replaying && activeTurn !== undefined && index > activeTurn}>
                  <div className="vh-bubble-meta">
                    <strong>{turn.speaker === 'Agent' ? active.agent : turn.speaker === 'Customer' ? active.customer : 'Your team'}</strong>
                    <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  </div>
                  <p className="vh-bubble">{turn.text}</p>
                </li>
              ))}
              {!active.turns.length && <li className="text-sm text-ink-muted">No transcript yet.</li>}
            </ol>
          </div>
          <span className="vh-copy-status" role="status">{copyResult?.id === active.id ? copyResult?.message : ''}</span>
        </> : <div className="vh-review-empty">
          <span className="vh-review-empty-icon"><ChatsCircle size={24} weight="duotone" /></span>
          <strong>{records.length ? 'Pick a record' : kind === 'Calls' ? 'No calls yet' : 'No conversations yet'}</strong>
          <p>{records.length ? 'Choose one from the history to read its transcript.' : kind === 'Calls'
            ? 'Calls your agents answer appear here with a transcript, duration and cost.'
            : 'WhatsApp and web chat threads appear here as customers message your agents.'}</p>
        </div>}
      </article>

      <aside className={`vh-history ${detail && active ? 'hidden md:flex' : 'flex'}`}>
        <div className="vh-desk-tools">
          <div className="vh-desk-title">
            <h2>{kind === 'Calls' ? 'Call history' : 'Conversations'}</h2>
            <span>{filtered.length}</span>
          </div>
          <label className="vh-desk-search">
            <MagnifyingGlass size={14} />
            <input aria-label={`Search ${kind.toLowerCase()}`} placeholder="Search" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(12); }} />
          </label>
          {statuses.length > 1 && <div className="vh-desk-filters" role="group" aria-label="Filter by status">
            {['', ...statuses].map((value) => (
              <button type="button" key={value || 'all'} aria-pressed={status === value}
                onClick={() => { setStatus(value); setLimit(12); }}>
                {value || 'All'}<span>{value ? records.filter((record) => record.status === value).length : records.length}</span>
              </button>
            ))}
          </div>}
        </div>
        <div className="vh-desk-items">
          {filtered.slice(0, limit).map((record, index, shown) => {
            const Icon = icons[record.channel];
            const attention = needsAttention(record);
            const day = dayLabel(record.at);
            const firstOfDay = day && day !== dayLabel(shown[index - 1]?.at);
            return <div key={record.id} className="contents">
            {firstOfDay && <h3 className="vh-day-heading">{day}</h3>}
            <button type="button" className="vh-desk-row" aria-pressed={active?.id === record.id} ref={active?.id === record.id ? selectedButton : undefined}
              onClick={() => {
                if (!detail && window.matchMedia('(max-width: 767px)').matches) focusOnChange.current = true;
                setSelection(record.id);
                setDetail(true);
              }}>
              <span className="vh-initials" data-attention={attention}>
                {initials(record.customer)}
                <span className="vh-initials-badge"><Icon size={9} weight="fill" /></span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="vh-desk-line"><span className="truncate">{record.customer}</span></span>
                <span className="vh-desk-meta">
                  <time>{record.at ? `${day} · ${timeOf(record.at)}` : record.date}</time>
                  <span aria-hidden="true">·</span>
                  <span className="vh-desk-status" data-attention={attention}>{record.status}</span>
                  {record.waitingSince && <WaitingChip since={record.waitingSince} slaMinutes={record.slaMinutes} />}
                </span>
                {record.turns.find((turn) => turn.speaker === 'Customer') && (
                  <span className="vh-history-preview">{record.turns.find((turn) => turn.speaker === 'Customer')?.text}</span>
                )}
              </span>
              <span className="vh-desk-go" aria-hidden="true"><ArrowUpRight size={14} /></span>
            </button>
            </div>;
          })}
          {filtered.length > limit && <button className="vh-more" type="button" onClick={() => setLimit(limit + 12)}>Show more <ArrowDown size={13} /></button>}
          {!filtered.length && <p className="px-4 py-8 text-sm text-ink-muted">{records.length ? 'Nothing matches. Try another search or status.' : 'Nothing here yet.'}</p>}
        </div>
      </aside>
    </section>
  );
}
