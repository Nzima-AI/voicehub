'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowDown, ArrowUpRight, ChatsCircle, Globe, MagnifyingGlass, PhoneCall, Robot, WhatsappLogo } from '@phosphor-icons/react';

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

export default function InteractionDesk({ records, kind }: { records: Interaction[]; kind: 'Conversations' | 'Calls' }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [selection, setSelection] = useState<Interaction['id']>();
  const [limit, setLimit] = useState(12);
  const [detail, setDetail] = useState(false);
  const statuses = Array.from(new Set(records.map((record) => record.status)));
  const query = search.trim().toLowerCase();
  const filtered = records.filter((record) =>
    (!status || record.status === status) && (!query || [record.customer, record.agent, record.channel, ...record.turns.map((turn) => turn.text)].some((text) => text.toLowerCase().includes(query)))
  );
  const active = filtered.find((record) => record.id === selection) ?? filtered[0];
  const Channel = active ? icons[active.channel] : ChatsCircle;
  return (
    <section className="vh-desk vh-surface" aria-label={kind}>
      <div className={`vh-desk-queue ${detail && active ? 'hidden md:flex' : 'flex'}`}>
        <div className="vh-desk-tools">
          <div className="flex items-center justify-between gap-2">
            <h2>{kind === 'Calls' ? 'Call log' : 'Inbox'}</h2>
            <span className="vh-count">{filtered.length}</span>
          </div>
          <label className="vh-desk-search">
            <MagnifyingGlass size={16} />
            <input aria-label={`Search ${kind.toLowerCase()}`} placeholder={kind === 'Calls' ? 'Find a call…' : 'Find a conversation…'} value={search} onChange={(e) => { setSearch(e.target.value); setLimit(12); }} />
          </label>
          {statuses.length > 1 && <select className="w-full border px-2 py-1.5 text-xs" aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setLimit(12); }}>
            <option value="">All statuses</option>
            {statuses.map((value) => <option key={value}>{value}</option>)}
          </select>}
        </div>
        <div className="vh-desk-items">
          {filtered.slice(0, limit).map((record, i) => {
            const Icon = icons[record.channel];
            return <button type="button" key={record.id} className="vh-desk-row" aria-pressed={active?.id === record.id} onClick={() => { setSelection(record.id); setDetail(true); }}>
              <span className={`vh-avatar vh-avatar-${i % 3}`}><Icon size={18} weight="duotone" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{record.customer}</span>
                <span className="block truncate text-xs text-ink-muted">{record.turns.find((turn) => turn.speaker === 'Customer')?.text ?? record.status}</span>
                <span className="vh-desk-meta">{record.channel} · {record.status}</span>
              </span>
            </button>;
          })}
          {filtered.length > limit && <button className="vh-more" type="button" onClick={() => setLimit(limit + 12)}>Show more <ArrowDown size={13} /></button>}
          {!filtered.length && <p className="px-5 py-8 text-sm text-ink-muted">No matching records.</p>}
        </div>
      </div>
      <div className={`vh-thread ${detail && active ? 'flex' : 'hidden md:flex'}`}>
        {active ? <>
          <div className="vh-thread-head">
            <button type="button" className="link mb-3 text-xs md:hidden" onClick={() => setDetail(false)}>Back to {kind.toLowerCase()}</button>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="vh-avatar"><Channel size={20} weight="duotone" /></span>
                <div><h2>{active.customer}</h2><p className="text-xs text-ink-muted">{active.channel} · {active.date}</p></div>
              </div>
              <span className="vh-count">{active.status}</span>
            </div>
          </div>
          <div className="vh-thread-body">
            {active.reason && <div className="vh-handoff"><strong>Handover reason</strong><p>{active.reason}</p></div>}
            {active.facts && <dl className="flex flex-wrap gap-3">
              {active.facts.map((fact) => <div key={fact.label} className="rounded-xl border border-line bg-white px-4 py-2"><dt className="text-xs text-ink-muted">{fact.label}</dt><dd className="font-medium">{fact.value}</dd></div>)}
            </dl>}
            <ol className="space-y-4" aria-label="Transcript">
              {active.turns.map((turn, index) => <li key={index} className={`vh-message ${turn.speaker === 'Customer' ? '' : 'vh-message-agent'}`}>
                <span>{turn.speaker === 'Agent' && <Robot size={14} />}{turn.speaker === 'Agent' ? active.agent : turn.speaker}</span>
                <p>{turn.text}</p>
              </li>)}
              {!active.turns.length && <li className="text-sm text-ink-muted">No transcript yet.</li>}
            </ol>
          </div>
          {active.href && <div className="border-t border-line p-4"><Link href={active.href} className="btn-primary btn-sm">{kind === 'Calls' ? 'Open call details' : 'Open conversation'}<ArrowUpRight size={14} /></Link></div>}
        </> : <div className="m-auto px-6 text-center text-sm text-ink-muted"><ChatsCircle size={30} className="mx-auto mb-3" />Select a record to view its transcript.</div>}
      </div>
    </section>
  );
}
