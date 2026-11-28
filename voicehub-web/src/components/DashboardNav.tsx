import Link from 'next/link';
import AccountSwitcher from './AccountSwitcher';

export default function DashboardNav({ accountName }: { accountName: string }) {
  return (
    <aside className="w-56 bg-teal-900 text-white p-6 flex flex-col">
      <div className="font-bold text-lg mb-1">VoiceHub</div>
      <div className="text-xs text-teal-100/70 mb-3">{accountName}</div>
      <AccountSwitcher />
      <nav className="space-y-1 text-sm">
        <Link href="/dashboard" className="block px-3 py-2 rounded-md hover:bg-teal-700">Overview</Link>
        <Link href="/dashboard/agents" className="block px-3 py-2 rounded-md hover:bg-teal-700">Agents</Link>
        <Link href="/dashboard/knowledge-bases" className="block px-3 py-2 rounded-md hover:bg-teal-700">Knowledge bases</Link>
        <Link href="/dashboard/numbers" className="block px-3 py-2 rounded-md hover:bg-teal-700">Numbers</Link>
        <Link href="/dashboard/campaigns" className="block px-3 py-2 rounded-md hover:bg-teal-700">Campaigns</Link>
        <Link href="/dashboard/leads" className="block px-3 py-2 rounded-md hover:bg-teal-700">Leads</Link>
        <Link href="/dashboard/conversations" className="block px-3 py-2 rounded-md hover:bg-teal-700">Conversations</Link>
        <Link href="/dashboard/tickets" className="block px-3 py-2 rounded-md hover:bg-teal-700">Tickets</Link>
        <Link href="/dashboard/billing" className="block px-3 py-2 rounded-md hover:bg-teal-700">Billing</Link>
      </nav>
    </aside>
  );
}
