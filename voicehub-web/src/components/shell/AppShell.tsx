'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import gsap from 'gsap';
import { List, MagnifyingGlass, Question, SignOut, Sparkle, X } from '@phosphor-icons/react';
import Sidebar, { Logo } from './Sidebar';
import CommandPalette, { OPEN_COMMANDS } from './CommandPalette';
import Tour, { OPEN_TOUR } from './Tour';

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
  const drawerRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);

  useEffect(() => setDrawer(false), [pathname]);

  useLayoutEffect(() => {
    if (drawer && drawerRef.current) gsap.fromTo(drawerRef.current, { x: -24, opacity: 0 }, { x: 0, opacity: 1, duration: 0.28, ease: 'power3.out' });
  }, [drawer]);

  // Each page settles in once when you arrive: a short rise, never on scroll.
  useLayoutEffect(() => {
    if (!mainRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('[data-rise]', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', stagger: 0.05, clearProps: 'transform' });
    }, mainRef);
    return () => ctx.revert();
  }, [pathname]);

  const initials = (userName || userEmail || '?').split(/[ @.]/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');

  return (
    <div className="vh-workspace flex min-h-screen">
      <div className="sticky top-0 hidden h-screen lg:block">
        <Sidebar accountName={accountName} counts={counts} />
      </div>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-teal-950/50" onClick={() => setDrawer(false)} />
          <div ref={drawerRef} className="relative h-full w-64">
            <Sidebar accountName={accountName} counts={counts} onNavigate={() => setDrawer(false)} />
            <button type="button" onClick={() => setDrawer(false)} className="absolute right-3 top-4 rounded-lg p-1.5 text-white/70 hover:bg-white/10" aria-label="Close menu"><X size={18} /></button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="vh-header sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur sm:px-8">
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
        <main ref={mainRef} className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-6 sm:px-8">{children}</main>
      </div>

      {!isDemo && <CommandPalette />}
      <Tour />
    </div>
  );
}
