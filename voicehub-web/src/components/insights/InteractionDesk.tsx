'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUpRight, CaretDown, ChatsCircle, Copy, Globe, MagnifyingGlass, Pause, PhoneCall, Play, WarningCircle, WhatsappLogo } from '@phosphor-icons/react';

export interface Interaction {
  id: string | number;
  customer: string;
  date: string;
  channel: 'WhatsApp' | 'Web chat' | 'Voice';
  status: string;
  agent: string;
  turns: { speaker: 'Customer' | 'Agent' | 'Team'; text: string }[];
  reason?: string | null;
  href?: string;
  facts?: { label: string; value: string }[];
}

const icons = { WhatsApp: WhatsappLogo, 'Web chat': Globe, Voice: PhoneCall };
const REPLAY_STEP_MS = 1600;

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
// A steady tone per customer, so the same person looks the same in every list.
const tone = (name: string) => [...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 4;
// A fine waveform per turn: more bars for longer turns, heights steady per text.
// The whole track holds about 220 bars, so long transcripts still fit.
const turnBars = (text: string, turns: number) => {
  const count = Math.max(6, Math.min(Math.floor(220 / Math.max(1, turns)), Math.round(text.length / 1.4)));
  return Array.from({ length: count }, (_, i) => 22 + ((text.charCodeAt(i % text.length) * 7 + i * 13) % 74));
};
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
          <div className="flex items-center justify-between gap-2">
            <h2>{kind === 'Calls' ? 'Call history' : 'Conversation history'}</h2>
            <span className="vh-count">{filtered.length}</span>
          </div>
          <label className="vh-desk-search">
            <MagnifyingGlass size={15} />
            <input aria-label={`Search ${kind.toLowerCase()}`} placeholder={kind === 'Calls' ? 'Find a call…' : 'Find a conversation…'} value={search} onChange={(e) => { setSearch(e.target.value); setLimit(12); }} />
          </label>
          {statuses.length > 1 && <label className="vh-history-filter">
            <select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setLimit(12); }}>
              <option value="">All statuses</option>
              {statuses.map((value) => <option key={value}>{value}</option>)}
            </select>
            <CaretDown size={13} aria-hidden="true" />
          </label>}
        </div>
        <div className="vh-desk-items">
          {filtered.slice(0, limit).map((record) => {
            const Icon = icons[record.channel];
            return <button type="button" key={record.id} className="vh-desk-row" aria-pressed={active?.id === record.id} ref={active?.id === record.id ? selectedButton : undefined}
              onClick={() => {
                if (!detail && window.matchMedia('(max-width: 767px)').matches) focusOnChange.current = true;
                setSelection(record.id);
                setDetail(true);
              }}>
              <span className="vh-initials" data-tone={tone(record.customer)}>
                {initials(record.customer)}
                <span className="vh-initials-badge"><Icon size={9} weight="fill" /></span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="vh-desk-line"><span className="truncate font-medium">{record.customer}</span><time>{record.date}</time></span>
                <span className="vh-history-preview">{record.turns.find((turn) => turn.speaker === 'Customer')?.text ?? record.status}</span>
                <span className="vh-desk-status" data-attention={needsAttention(record)}><i aria-hidden="true" />{record.status}</span>
              </span>
            </button>;
          })}
          {filtered.length > limit && <button className="vh-more" type="button" onClick={() => setLimit(limit + 12)}>Show more <ArrowDown size={13} /></button>}
          {!filtered.length && <p className="px-4 py-8 text-sm text-ink-muted">{records.length ? 'No matching records. Try a different search or status.' : 'Nothing here yet.'}</p>}
        </div>
      </aside>
    </section>
  );
}
