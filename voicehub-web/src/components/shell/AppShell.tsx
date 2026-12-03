'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { List, MagnifyingGlass, Question, SignOut, Sparkle, X } from '@phosphor-icons/react';
import Sidebar, { Logo } from './Sidebar';
import CommandPalette, { OPEN_COMMANDS } from './CommandPalette';
import Tour, { OPEN_TOUR } from './Tour';

const SIDEBAR_PREFERENCE = 'voicehub:sidebar-collapsed';

export default function AppShell({
  accountName,
  userName,
  userEmail,
  counts,
  children,
}: {
  accountName: string;
  userName: string | null;
  userEmail: string | null;
  counts: { needsPerson: number; openTickets: number };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isDemo = pathname === '/dashboard/demo';
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(SIDEBAR_PREFERENCE) === 'true');
    } catch {
      // The sidebar still works when browser storage is unavailable.
    }
  }, []);

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(SIDEBAR_PREFERENCE, String(next));
    } catch {
      // The current session still uses the selected layout.
    }
  }

  useEffect(() => setDrawer(false), [pathname]);

  const initials = (userName || userEmail || '?').split(/[ @.]/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');

  return (
    <div className="vh-workspace flex min-h-screen">
      <div className="vh-sidebar-dock sticky top-0 hidden h-screen lg:block">
        <Sidebar accountName={accountName} counts={counts} collapsed={collapsed} onToggle={toggleSidebar} />
      </div>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-teal-950/50" onClick={() => setDrawer(false)} />
          <div className="relative h-full w-64 p-3">
            <Sidebar accountName={accountName} counts={counts} onNavigate={() => setDrawer(false)} />
            <button type="button" onClick={() => setDrawer(false)} className="absolute right-6 top-6 rounded-full bg-white p-2 text-ink-soft hover:bg-canvas" aria-label="Close menu"><X size={18} /></button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="vh-header sticky top-0 z-30 flex h-16 items-center gap-3 px-4 sm:px-8">
          <button type="button" onClick={() => setDrawer(true)} className="-ml-1 rounded-lg p-2 text-ink hover:bg-white lg:hidden" aria-label="Open menu"><List size={20} /></button>
          <span className="flex items-center gap-2 lg:hidden"><Logo className="h-5 w-5" /><span className="font-medium">VoiceHub</span></span>
          {!isDemo && <button
            type="button"
            data-tour="search"
            onClick={() => window.dispatchEvent(new Event(OPEN_COMMANDS))}
            className="ml-auto flex h-10 w-full max-w-sm items-center gap-2.5 rounded-full border border-line bg-white px-4 text-sm text-ink-muted shadow-card transition hover:border-ink/20 lg:ml-0"
          >
            <MagnifyingGlass size={16} />
            <span className="flex-1 truncate text-left">Search or jump to…</span>
            <span className="kbd hidden sm:inline-flex">⌘K</span>
          </button>}
          {isDemo && <span className="hidden text-sm font-medium text-ink-soft sm:inline">Gauteng Homeware <span className="ml-2 vh-count">Read-only demo</span></span>}
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <Link href={pathname === '/dashboard/demo' ? '/dashboard' : '/dashboard/demo'} className="flex items-center gap-1.5 rounded-full p-2 text-sm text-ink-soft hover:bg-white" aria-label={pathname === '/dashboard/demo' ? 'Exit demo mode' : 'Open demo mode'}>
              <Sparkle size={18} /><span className="hidden sm:inline">{pathname === '/dashboard/demo' ? 'Exit demo' : 'Demo mode'}</span>
            </Link>
            {!isDemo && <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_TOUR))} className="rounded-full p-2.5 text-ink-soft hover:bg-white" aria-label="Take the tour" title="Take the tour"><Question size={19} /></button>}
            <div className="ml-2 hidden items-center gap-2.5 rounded-full border border-line bg-white py-1 pl-1 pr-1 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-900 text-xs font-medium text-white">{initials}</span>
              <span className="hidden max-w-[160px] truncate text-sm md:block">{userName || userEmail}</span>
              <button type="button" onClick={() => signOut({ callbackUrl: '/' })} className="rounded-full p-2 text-ink-muted hover:bg-canvas" aria-label="Sign out" title="Sign out"><SignOut size={16} /></button>
            </div>
          </div>
        </header>
        <main className="vh-main mx-auto w-full max-w-[1500px] flex-1 px-4 pb-8 pt-4 sm:px-8">{children}</main>
      </div>

      {!isDemo && <CommandPalette />}
      <Tour />
    </div>
  );
}
