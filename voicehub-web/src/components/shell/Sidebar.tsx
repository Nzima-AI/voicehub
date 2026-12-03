'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import {
  SquaresFour, ChatsCircle, PhoneCall, Ticket, ChartLineUp, Robot, BookOpenText, Hash,
  Megaphone, UsersThree, ClockCounterClockwise, Quotes, CreditCard, PlugsConnected, ListChecks, type Icon,
} from '@phosphor-icons/react';
import { demoHref, demoSections, demoView } from '@/app/dashboard/demo/navigation';
import AccountSwitcher from '../AccountSwitcher';

interface Item { href: string; label: string; icon: Icon; badge?: number; exact?: boolean }

export default function Sidebar({
  accountName,
  counts,
  onNavigate,
}: {
  accountName: string;
  counts: { needsPerson: number; openTickets: number };
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const isDemo = pathname === '/dashboard/demo';
  const view = useSearchParams().get('view') ?? 'overview';
  const groups: { label: string; items: Item[] }[] = [
    {
      label: 'Workspace',
      items: [
        { href: '/dashboard', label: 'Overview', icon: SquaresFour, exact: true },
        { href: '/dashboard/conversations', label: 'Conversations', icon: ChatsCircle, badge: counts.needsPerson },
        { href: '/dashboard/calls', label: 'Calls', icon: PhoneCall },
        { href: '/dashboard/tickets', label: 'Tickets', icon: Ticket, badge: counts.openTickets },
        { href: '/dashboard/analytics', label: 'Analytics', icon: ChartLineUp },
      ],
    },
    {
      label: 'Build',
      items: [
        { href: '/dashboard/agents', label: 'Agents', icon: Robot },
        { href: '/dashboard/knowledge-bases', label: 'Knowledge bases', icon: BookOpenText },
        { href: '/dashboard/numbers', label: 'Numbers', icon: Hash },
      ],
    },
    {
      label: 'Grow',
      items: [
        { href: '/dashboard/campaigns', label: 'Campaigns', icon: Megaphone },
        { href: '/dashboard/leads', label: 'Leads', icon: UsersThree },
      ],
    },
    {
      label: 'Account',
      items: [
        { href: '/dashboard/activity', label: 'Activity', icon: ClockCounterClockwise },
        { href: '/dashboard/settings/saved-replies', label: 'Saved replies', icon: Quotes },
        { href: '/dashboard/settings/apollo', label: 'Apollo', icon: PlugsConnected },
        { href: '/dashboard/billing', label: 'Billing', icon: CreditCard },
        { href: '/dashboard/settings/setup', label: 'Setup', icon: ListChecks },
      ],
    },
  ];

  const isActive = (item: Item) =>
    isDemo ? demoView(item.label) === view : item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + '/');

  // One indicator glides to the current page's row instead of each row
  // switching its own background.
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    const nav = navRef.current, ind = indicatorRef.current;
    const row = nav?.querySelector<HTMLElement>('[data-active="true"]');
    if (!nav || !ind) return;
    if (!row) { gsap.set(ind, { opacity: 0 }); return; }
    const y = row.offsetTop, h = row.offsetHeight;
    if (first.current) {
      gsap.set(ind, { y, height: h, opacity: 1 });
      first.current = false;
    } else {
      gsap.to(ind, { y, height: h, opacity: 1, duration: 0.32, ease: 'power3.out' });
    }
  }, [pathname, view]);

  return (
    <aside className="vh-sidebar flex h-full w-64 flex-col bg-teal-950 text-white" data-tour="sidebar">
      <div className="px-5 pb-4 pt-5">
        <Link href={isDemo ? demoHref('Overview') : '/dashboard'} className="flex items-center gap-2.5" onClick={onNavigate}>
          <Logo />
          <span className="text-[17px] font-medium tracking-tight">VoiceHub</span>
        </Link>
        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
          <div className="text-[11px] text-white/45">{isDemo ? 'Demo mode' : 'Workspace'}</div>
          <div className="truncate text-sm font-medium text-white/90">{isDemo ? 'Gauteng Homeware' : accountName}</div>
          {!isDemo && <AccountSwitcher />}
        </div>
      </div>

      <nav ref={navRef} className="relative flex-1 overflow-y-auto px-3 pb-6" aria-label="Dashboard">
        <span ref={indicatorRef} aria-hidden className="pointer-events-none absolute left-3 right-3 top-0 rounded-lg bg-white/[0.09] opacity-0" />
        {groups.map((g) => (
          <div key={g.label} className="mt-4 first:mt-0">
            <div className="px-3 pb-1.5 text-[11px] font-medium text-white/55">{g.label}</div>
            <ul className="space-y-0.5">
              {g.items.filter((item) => !isDemo || demoSections.some((section) => section === item.label)).map((item) => {
                const active = isActive(item);
                const IconC = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={isDemo ? demoHref(item.label) : item.href}
                      onClick={onNavigate}
                      data-active={active}
                      aria-current={active ? 'page' : undefined}
                      className={`relative flex h-9 items-center gap-3 rounded-lg px-3 text-[14px] transition-colors ${
                        active ? 'text-white' : 'text-white/65 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      <IconC size={18} weight={active ? 'fill' : 'regular'} className={active ? 'text-orange-500' : ''} />
                      <span className="flex-1">{item.label}</span>
                      {!isDemo && !!item.badge && (
                        <span className="min-w-5 rounded-full bg-orange-500 px-1.5 text-center text-[11px] font-medium leading-5 text-teal-950">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-6 w-6 ${className}`} aria-hidden>
      <rect x="2" y="2.5" width="20" height="5.5" rx="2.75" fill="#f2924a" />
      <rect x="2" y="9.25" width="14" height="5.5" rx="2.75" fill="#f2924a" opacity=".75" />
      <rect x="2" y="16" width="8" height="5.5" rx="2.75" fill="#f2924a" opacity=".5" />
    </svg>
  );
}
