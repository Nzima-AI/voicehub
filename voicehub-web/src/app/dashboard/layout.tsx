import './workspace.css';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import Providers from '@/components/Providers';
import AppShell from '@/components/shell/AppShell';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ws = await getWorkspace();

  const [needsPerson, openTickets] = await Promise.all([
    db.conversation.count({ where: { accountId: ws.accountId, status: 'HUMAN' } }),
    db.supportTicket.count({ where: { accountId: ws.accountId, status: { not: 'RESOLVED' } } }),
  ]);

  return (
    <Providers>
      <AppShell accountName={ws.accountName} userName={ws.name} userEmail={ws.email} counts={{ needsPerson, openTickets }}>
        {children}
      </AppShell>
    </Providers>
  );
}
