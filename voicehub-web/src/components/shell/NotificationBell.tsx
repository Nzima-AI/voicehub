'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, ChatsCircle, ClockCountdown, CreditCard, Gauge, Lightbulb } from '@phosphor-icons/react';

interface Item { id: string; kind: string; title: string; body: string | null; href: string | null; read: boolean; at: string }

const ICONS: Record<string, typeof Bell> = { handover: ChatsCircle, sla: ClockCountdown, usage: Gauge, billing: CreditCard, gap: Lightbulb };

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

/** The header bell: unread count, the latest alerts, and mark-as-read. Refreshes every minute. */
export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ unread: number; items: Item[] }>({ unread: 0, items: [] });
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (res.ok) setData(await res.json());
    } catch { /* offline: keep what we have */ }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 60_000);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  async function markRead(body: { id?: string; all?: boolean }) {
    setData((d) => ({
      unread: body.all ? 0 : Math.max(0, d.unread - (d.items.find((i) => i.id === body.id && !i.read) ? 1 : 0)),
      items: d.items.map((i) => (body.all || i.id === body.id ? { ...i, read: true } : i)),
    }));
    await fetch('/api/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
  }

  return (
    <div className="vh-bell" ref={box}>
      <button type="button" className="vh-round" aria-label={`Notifications${data.unread ? `, ${data.unread} unread` : ''}`} aria-expanded={open} onClick={() => { setOpen(!open); if (!open) load(); }}>
        <Bell size={19} />
        {data.unread > 0 && <span className="vh-bell-count">{data.unread > 9 ? '9+' : data.unread}</span>}
      </button>
      {open && (
        <div className="vh-bell-panel" role="dialog" aria-label="Notifications">
          <div className="vh-bell-head">
            <strong>Notifications</strong>
            {data.unread > 0 && <button type="button" onClick={() => markRead({ all: true })}>Mark all read</button>}
          </div>
          {data.items.length === 0 ? <p className="vh-bell-empty">Nothing yet. Handovers, long waits and billing alerts show up here.</p> : (
            <ul>
              {data.items.map((n) => {
                const Icon = ICONS[n.kind] ?? Bell;
                const content = <>
                  <span className={`vh-bell-icon vh-bell-icon--${n.kind}`}><Icon size={16} /></span>
                  <span className="min-w-0 flex-1"><strong>{n.title}</strong>{n.body && <span>{n.body}</span>}<time>{ago(n.at)}</time></span>
                  {!n.read && <i aria-label="Unread" />}
                </>;
                return <li key={n.id} data-read={n.read}>
                  {n.href ? <Link href={n.href} onClick={() => { markRead({ id: n.id }); setOpen(false); }}>{content}</Link>
                    : <button type="button" onClick={() => markRead({ id: n.id })}>{content}</button>}
                </li>;
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
