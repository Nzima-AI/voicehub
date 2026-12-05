'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  CaretDoubleLeft, SquaresFour, ChatsCircle, PhoneCall, Ticket, ChartLineUp, Robot, BookOpenText, Hash,
  Megaphone, UsersThree, ClockCounterClockwise, Quotes, CreditCard, PlugsConnected, ListChecks, UserCircleGear, Question, Clock, Code, LockKey, Plug, EnvelopeSimple, AddressBook, Buildings, Handshake, type Icon,
} from '@phosphor-icons/react';
import { demoHref, demoSections, demoView } from '@/app/dashboard/demo/navigation';
import AccountSwitcher from '../AccountSwitcher';

interface Item { href: string; label: string; icon: Icon; badge?: number; exact?: boolean }

export default function Sidebar({
  accountName,
  staff = false,
  counts,
  onNavigate,
  collapsed = false,
  onToggle,
}: {
  accountName: string;
  staff?: boolean;
  counts: { needsPerson: number; openTickets: number; openGaps: number };
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggle?: () => void;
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
        { href: '/dashboard/knowledge-gaps', label: 'Unanswered', icon: Question, badge: counts.openGaps },
        { href: '/dashboard/numbers', label: 'Numbers', icon: Hash },
      ],
    },
    {
      label: 'Grow',
      items: [
        { href: '/dashboard/campaigns', label: 'Campaigns', icon: Megaphone },
        { href: '/dashboard/leads', label: 'Leads', icon: UsersThree },
        { href: '/dashboard/customers', label: 'Customers', icon: AddressBook },
      ],
    },
    {
      label: 'Account',
      items: [
        { href: '/dashboard/activity', label: 'Activity', icon: ClockCounterClockwise },
        { href: '/dashboard/settings/saved-replies', label: 'Saved replies', icon: Quotes },
        { href: '/dashboard/settings/hours', label: 'Hours and alerts', icon: Clock },
        { href: '/dashboard/settings/apollo', label: 'Apollo', icon: PlugsConnected },
        { href: '/dashboard/settings/email', label: 'Email inbox', icon: EnvelopeSimple },
        { href: '/dashboard/settings/integrations', label: 'Integrations', icon: Plug },
        { href: '/dashboard/settings/developers', label: 'Developers', icon: Code },
        { href: '/dashboard/settings/privacy', label: 'Privacy and data', icon: LockKey },
        { href: '/dashboard/account', label: 'Account and team', icon: UserCircleGear },
        { href: '/dashboard/agency', label: 'Agency', icon: Buildings },
        { href: '/dashboard/billing', label: 'Billing', icon: CreditCard },
        { href: '/dashboard/settings/setup', label: 'Setup', icon: ListChecks },
        ...(staff ? [{ href: '/dashboard/staff', label: 'Custom plans', icon: Handshake }] : []),
      ],
    },
  ];

  const isActive = (item: Item) =>
    isDemo ? demoView(item.label) === view : item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + '/');

  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  return (
    <aside className="vh-sidebar flex h-full flex-col" data-tour="sidebar" data-collapsed={collapsed}>
      <div className="vh-sidebar-top">
        <Link href={isDemo ? demoHref('Overview') : '/dashboard'} className="vh-sidebar-brand flex items-center gap-2.5" onClick={onNavigate} aria-label="VoiceHub">
          <span className="vh-brand-mark"><Logo /></span>
          <span className="vh-sidebar-label text-[20px] font-semibold tracking-tight">VoiceHub</span>
        </Link>
        <div className="vh-workspace-picker mt-4 px-3 py-2.5">
          <div className="text-[11px] text-ink-muted">{isDemo ? 'Demo mode' : 'Workspace'}</div>
          <div className="truncate text-sm font-semibold">{isDemo ? 'Gauteng Homeware' : accountName}</div>
          {!isDemo && <AccountSwitcher />}
        </div>
      </div>

      <nav id={onToggle ? 'voicehub-desktop-nav' : undefined} className="vh-sidebar-nav relative flex-1 overflow-y-auto" aria-label="Dashboard">
        {groups.map((g) => (
          <div key={g.label} className="mt-4 first:mt-0">
            <div className="vh-sidebar-section px-3 pb-1.5 text-[11px] font-medium text-ink-muted">{g.label}</div>
            <ul className="space-y-0.5">
              {g.items.filter((item) => !isDemo || demoSections.some((section) => section === item.label)).map((item) => {
                const active = isActive(item);
                const IconC = item.icon;
                const badge = isDemo ? 0 : item.badge ?? 0;
                const label = badge ? `${item.label} (${badge})` : item.label;
                return (
                  <li key={item.href}>
                    <Link
                      href={isDemo ? demoHref(item.label) : item.href}
                      onClick={onNavigate}
                      data-active={active}
                      aria-current={active ? 'page' : undefined}
                      aria-label={label}
                      title={collapsed ? label : undefined}
                      className="vh-nav-link"
                    >
                      <span className="vh-nav-icon"><IconC size={16} weight={active ? 'fill' : 'regular'} /></span>
                      <span className="vh-sidebar-label flex-1">{item.label}</span>
                      {badge > 0 && (
                        <span className="vh-sidebar-badge min-w-5 rounded-full bg-orange-500 px-1.5 text-center text-[11px] font-medium leading-5 text-teal-950" aria-hidden="true">
                          {badge}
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

      {onToggle && (
        <div className="vh-sidebar-footer">
          <button type="button" className="vh-sidebar-toggle" aria-label={toggleLabel} title={toggleLabel}
            aria-expanded={!collapsed} aria-controls="voicehub-desktop-nav" onClick={onToggle}>
            <span className="vh-nav-icon"><CaretDoubleLeft size={16} weight="bold" aria-hidden="true" /></span>
            <span className="vh-sidebar-label">{toggleLabel}</span>
          </button>
        </div>
      )}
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
