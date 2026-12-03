'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUpRight, CaretDown, ChatCircleDots, ChatsCircle, Copy, Globe, MagnifyingGlass, PhoneCall, Robot, WarningCircle, WhatsappLogo } from '@phosphor-icons/react';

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

export default function InteractionDesk({ records, kind, initialSelection }: { records: Interaction[]; initialSelection?: Interaction['id']; kind: 'Conversations' | 'Calls' }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [selection, setSelection] = useState(initialSelection);
  const [copyResult, setCopyResult] = useState<{ id: Interaction['id']; message: string }>();
  const [limit, setLimit] = useState(12);
  const [inspected, setInspected] = useState<{ id: Interaction['id']; index: number }>();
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
  const largestTurn = Math.max(1, ...((active?.turns ?? []).map((turn) => turn.text.length)));

  function inspectTurn(id: Interaction['id'], index: number) {
    setInspected({ id, index });
    turnList.current?.children[index]?.scrollIntoView({
      block: 'nearest',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  useEffect(() => {
    if (threadBody.current) threadBody.current.scrollTop = 0;
  }, [active?.id]);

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
  return (
    <section className="vh-desk vh-surface" aria-label={kind}>
      <article className={`vh-thread ${detail && active ? 'flex' : 'hidden md:flex'}`} aria-label="Transcript viewer">
        {active ? <>
          <header className="vh-thread-head">
            <button type="button" ref={backButton} className="vh-history-back md:hidden" onClick={() => { focusOnChange.current = true; setDetail(false); }}>
              <ArrowLeft size={15} />Back to history
            </button>
            <div className="vh-thread-title">
              <span className="vh-avatar"><Channel size={21} weight="duotone" /></span>
              <div className="min-w-0">
                <h2 className="break-words">{active.customer}</h2>
                <p>{active.channel} <span aria-hidden="true">·</span> {active.date}</p>
              </div>
              <span className="vh-thread-status" data-attention={Boolean(active.reason || active.status === 'Transferred' || active.status === 'Needs a person')}>
                <span aria-hidden="true" />{active.status}
              </span>
            </div>
            <dl className="vh-thread-metadata">
              <div><dt>Agent</dt><dd>{active.agent}</dd></div>
              {active.facts?.filter((fact) => fact.label !== 'Agent').map((fact) => (
                <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>
              ))}
            </dl>
            {active.turns.length > 1 && <div className="vh-turn-map">
              <div className="vh-turn-map-top">
                <span>{active.turns.length} transcript turns</span>
                <div>{Array.from(new Set(active.turns.map((turn) => turn.speaker))).map((speaker) => (
                  <span key={speaker} data-speaker={speaker.toLowerCase()}><i aria-hidden="true" />{speaker}</span>
                ))}</div>
              </div>
              <div className="vh-turn-track" role="group" aria-label="Jump to transcript turn">
                {active.turns.map((turn, index) => (
                  <button type="button" key={index} data-speaker={turn.speaker.toLowerCase()}
                    aria-label={`Turn ${index + 1}, ${turn.speaker.toLowerCase()}`}
                    aria-pressed={activeTurn === index} onClick={() => inspectTurn(active.id, index)}
                    style={{ flexGrow: 1 + 2 * turn.text.length / largestTurn }}><span /></button>
                ))}
              </div>
            </div>}
          </header>
          <div className="vh-thread-body" ref={threadBody}>
            {active.reason && <div className="vh-handoff">
              <WarningCircle size={19} weight="duotone" aria-hidden="true" />
              <div><strong>Handover reason</strong><p>{active.reason}</p></div>
            </div>}
            <ol className="vh-transcript" aria-label="Transcript" ref={turnList}>
              {active.turns.map((turn, index) => {
                const SpeakerIcon = turn.speaker === 'Agent' ? Robot : ChatCircleDots;
                return <li key={index} className="vh-message" data-speaker={turn.speaker.toLowerCase()} data-inspected={activeTurn === index}>
                  <span className="vh-message-icon"><SpeakerIcon size={19} weight="regular" aria-hidden="true" /></span>
                  <div className="vh-message-content">
                    <div><strong>{turn.speaker === 'Agent' ? active.agent : turn.speaker === 'Customer' ? active.customer : turn.speaker}</strong><span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span></div>
                    <p>{turn.text}</p>
                  </div>
                </li>;
              })}
              {!active.turns.length && <li className="text-sm text-ink-muted">No transcript yet.</li>}
            </ol>
          </div>
          <footer className="vh-thread-actions">
            {active.turns.length > 0 && <button type="button" className="btn-ghost btn-sm" onClick={() => copyTranscript(active)}><Copy size={15} />Copy transcript</button>}
            <span className="vh-copy-status" role="status">{copyResult?.id === active.id ? copyResult?.message : ''}</span>
            {active.href && <Link href={active.href} className="btn-primary btn-sm">{kind === 'Calls' ? 'Open call details' : 'Open conversation'}<ArrowUpRight size={14} /></Link>}
          </footer>
        </> : <div className="m-auto px-6 py-12 text-center text-sm text-ink-muted"><ChatsCircle size={30} className="mx-auto mb-3" />Select a record to view its transcript.</div>}
      </article>
      <div className={`vh-desk-queue ${detail && active ? 'hidden md:flex' : 'flex'}`}>
        <div className="vh-history">
          <div className="vh-desk-tools">
            <div className="flex items-center justify-between gap-2">
              <h2>{kind === 'Calls' ? 'Call history' : 'Conversation history'}</h2>
              <span className="vh-count">{filtered.length}</span>
            </div>
            <label className="vh-desk-search">
              <MagnifyingGlass size={16} />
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
                <span className={`vh-avatar ${record.channel === 'Web chat' ? 'vh-avatar-2' : ''}`}><Icon size={18} weight="duotone" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{record.customer}</span>
                  <span className="vh-history-preview">{record.turns.find((turn) => turn.speaker === 'Customer')?.text ?? record.status}</span>
                  <span className="vh-desk-meta"><span data-attention={record.status === 'Needs a person' || record.status === 'Transferred'}>{record.status}</span><time>{record.date}</time></span>
                </span>
              </button>;
            })}
            {filtered.length > limit && <button className="vh-more" type="button" onClick={() => setLimit(limit + 12)}>Show more <ArrowDown size={13} /></button>}
            {!filtered.length && <p className="px-5 py-8 text-sm text-ink-muted">{records.length ? 'No matching records. Try a different search or status.' : 'No records in this view yet.'}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
