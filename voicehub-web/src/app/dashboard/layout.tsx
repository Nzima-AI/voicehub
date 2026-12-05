import './workspace.css';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import Providers from '@/components/Providers';
import AppShell from '@/components/shell/AppShell';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ws = await getWorkspace();

  const [needsPerson, openTickets, openGaps] = await Promise.all([
    db.conversation.count({ where: { accountId: ws.accountId, status: 'HUMAN' } }),
    db.supportTicket.count({ where: { accountId: ws.accountId, status: { not: 'RESOLVED' } } }),
    db.knowledgeGap.count({ where: { accountId: ws.accountId, status: 'OPEN' } }),
  ]);

  return (
    <Providers>
      <AppShell accountName={ws.accountName} userName={ws.name} userEmail={ws.email} counts={{ needsPerson, openTickets, openGaps }}>
        {children}
      </AppShell>
    </Providers>
  );
}
