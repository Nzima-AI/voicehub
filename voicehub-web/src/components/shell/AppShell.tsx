'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { BookOpenText, List, MagnifyingGlass, Question, SignOut, Sparkle, X } from '@phosphor-icons/react';
import Sidebar, { Logo } from './Sidebar';
import CommandPalette, { OPEN_COMMANDS } from './CommandPalette';
import Tour, { OPEN_TOUR } from './Tour';
import PageMotion from '../PageMotion';
import NotificationBell from './NotificationBell';

const SIDEBAR_PREFERENCE = 'voicehub:sidebar-collapsed';

export default function AppShell({
  accountName,
  userName,
  userEmail,
  staff = false,
  counts,
  children,
}: {
  accountName: string;
  userName: string | null;
  userEmail: string | null;
  staff?: boolean;
  counts: { needsPerson: number; openTickets: number; openGaps: number };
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
        <Sidebar accountName={accountName} staff={staff} counts={counts} collapsed={collapsed} onToggle={toggleSidebar} />
      </div>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-teal-950/50" onClick={() => setDrawer(false)} />
          <div className="relative h-full w-64 p-3">
            <Sidebar accountName={accountName} staff={staff} counts={counts} onNavigate={() => setDrawer(false)} />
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
            className="vh-search-pill ml-auto lg:ml-0"
          >
            <MagnifyingGlass size={18} />
            <span className="flex-1 truncate text-left">Search something</span>
            <span className="kbd hidden sm:inline-flex">⌘K</span>
          </button>}
          {isDemo && <span className="hidden text-sm font-medium text-ink-soft sm:inline">Gauteng Homeware <span className="ml-2 vh-count">Read-only demo</span></span>}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Link href={pathname === '/dashboard/demo' ? '/dashboard' : '/dashboard/demo'} className="vh-round-pill" aria-label={pathname === '/dashboard/demo' ? 'Exit demo mode' : 'Open demo mode'}>
              <Sparkle size={17} /><span className="hidden sm:inline">{pathname === '/dashboard/demo' ? 'Exit demo' : 'Demo'}</span>
            </Link>
            {!isDemo && <NotificationBell />}
            <Link href="/docs" target="_blank" className="vh-round hidden sm:grid" aria-label="Docs (opens in a new tab)" title="Docs"><BookOpenText size={18} /></Link>
            {!isDemo && <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_TOUR))} className="vh-round hidden sm:grid" aria-label="Take the tour" title="Take the tour"><Question size={19} /></button>}
            <button type="button" onClick={() => signOut({ callbackUrl: '/' })} className="vh-round hidden sm:grid" aria-label="Sign out" title="Sign out"><SignOut size={18} /></button>
            <Link href="/dashboard/account" className="vh-avatar-round" title={`${userName || userEmail || ''} · Account`} aria-label="Account and team">{initials}</Link>
          </div>
        </header>
        <main className="vh-main mx-auto w-full max-w-[1500px] flex-1 px-4 pb-8 pt-4 sm:px-8"><PageMotion>{children}</PageMotion></main>
      </div>

      {!isDemo && <CommandPalette />}
      <Tour />
    </div>
  );
}
