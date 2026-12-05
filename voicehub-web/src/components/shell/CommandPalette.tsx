'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { MagnifyingGlass, ArrowElbowDownLeft, CircleNotch } from '@phosphor-icons/react';
import { quickSearch, type CommandResult } from './command-actions';

export const OPEN_COMMANDS = 'voicehub:open-commands';

const PAGES: CommandResult[] = [
  { group: 'Go to', label: 'Overview', href: '/dashboard' },
  { group: 'Go to', label: 'Conversations that need a person', href: '/dashboard/conversations?view=human' },
  { group: 'Go to', label: 'Calls', href: '/dashboard/calls' },
  { group: 'Go to', label: 'Tickets', href: '/dashboard/tickets' },
  { group: 'Go to', label: 'Analytics', href: '/dashboard/analytics' },
  { group: 'Go to', label: 'Agents', href: '/dashboard/agents' },
  { group: 'Go to', label: 'Knowledge bases', href: '/dashboard/knowledge-bases' },
  { group: 'Go to', label: 'Unanswered questions', href: '/dashboard/knowledge-gaps' },
  { group: 'Go to', label: 'Hours and alerts', href: '/dashboard/settings/hours' },
  { group: 'Go to', label: 'Developers: API keys and webhooks', href: '/dashboard/settings/developers' },
  { group: 'Go to', label: 'Privacy and data', href: '/dashboard/settings/privacy' },
  { group: 'Go to', label: 'Integrations: shop and calendar', href: '/dashboard/settings/integrations' },
  { group: 'Go to', label: 'Email inbox', href: '/dashboard/settings/email' },
  { group: 'Go to', label: 'Agency: client workspaces', href: '/dashboard/agency' },
  { group: 'Go to', label: 'Customers: history by number or email', href: '/dashboard/customers' },
  { group: 'Go to', label: 'Two-step sign-in', href: '/dashboard/account/security' },
  { group: 'Go to', label: 'Campaigns', href: '/dashboard/campaigns' },
  { group: 'Go to', label: 'Leads', href: '/dashboard/leads' },
  { group: 'Go to', label: 'Activity log', href: '/dashboard/activity' },
  { group: 'Go to', label: 'Saved replies', href: '/dashboard/settings/saved-replies' },
  { group: 'Go to', label: 'Account and team', href: '/dashboard/account' },
  { group: 'Go to', label: 'Billing', href: '/dashboard/billing' },
  { group: 'Go to', label: 'Setup', href: '/dashboard/settings/setup' },
  { group: 'Create', label: 'New agent', href: '/dashboard/agents/new' },
  { group: 'Create', label: 'New knowledge base', href: '/dashboard/knowledge-bases/new' },
  { group: 'Create', label: 'New campaign', href: '/dashboard/campaigns/new' },
];

export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<CommandResult[]>([]);
  const [active, setActive] = useState(0);
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_COMMANDS, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_COMMANDS, onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setQ('');
    setResults([]);
    setActive(0);
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  // Opens with a short drop-and-settle; the overlay fades with it.
  useLayoutEffect(() => {
    if (!open || !boxRef.current || !overlayRef.current) return;
    gsap.fromTo(overlayRef.current, { opacity: 0 }, { opacity: 1, duration: 0.18, ease: 'power1.out' });
    gsap.fromTo(boxRef.current, { opacity: 0, y: -10, scale: 0.985 }, { opacity: 1, y: 0, scale: 1, duration: 0.28, ease: 'power3.out' });
  }, [open]);

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setResults([]); return; }
    const t = setTimeout(() => start(async () => setResults(await quickSearch(text))), 180);
    return () => clearTimeout(t);
  }, [q]);

  const needle = q.trim().toLowerCase();
  const pages = PAGES.filter((p) => !needle || p.label.toLowerCase().includes(needle));
  const items = [...results, ...pages];

  const go = useCallback((item?: CommandResult) => {
    if (!item) return;
    setOpen(false);
    router.push(item.href);
  }, [router]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    if (e.key === 'Enter') { e.preventDefault(); go(items[active]); }
  }

  if (!mounted || !open) return null;

  let lastGroup = '';
  return createPortal(
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-start justify-center bg-teal-950/40 px-4 pt-[12vh]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
    >
      <div ref={boxRef} role="dialog" aria-modal="true" aria-label="Search and go to" className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-white shadow-pop">
        <div className="flex items-center gap-3 border-b border-line px-4">
          {pending ? <CircleNotch size={18} className="animate-spin text-ink-muted" /> : <MagnifyingGlass size={18} className="text-ink-muted" />}
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => { setQ(e.target.value); setActive(0); }}
            onKeyDown={onKeyDown}
            placeholder="Search agents, phone numbers, tickets, leads…"
            aria-label="Search"
            className="h-14 flex-1 border-0 bg-transparent px-0 text-[15px] ring-0 focus:ring-0"
          />
          <span className="kbd">Esc</span>
        </div>
        <ul className="max-h-[52vh] overflow-y-auto p-2" role="listbox">
          {items.map((item, i) => {
            const head = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            return (
              <li key={`${item.group}-${item.href}-${i}`}>
                {head && <div className="px-3 pb-1 pt-3 text-[11px] font-medium text-ink-muted">{head}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(item)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${i === active ? 'bg-canvas text-ink' : 'text-ink-soft'}`}
                >
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.detail && <span className="truncate text-xs text-ink-muted">{item.detail}</span>}
                  {i === active && <ArrowElbowDownLeft size={14} className="text-ink-muted" />}
                </button>
              </li>
            );
          })}
          {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-ink-muted">Nothing matches “{q.trim()}”.</li>}
        </ul>
      </div>
    </div>,
    document.body
  );
}
