import './workspace.css';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import Providers from '@/components/Providers';
import AppShell from '@/components/shell/AppShell';
import VerifyBar from '@/components/shell/VerifyBar';
import { isConfigured } from '@/lib/integrations';
import { isStaff } from '@/lib/staff';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ws = await getWorkspace();

  const [needsPerson, openTickets, openGaps, me] = await Promise.all([
    db.conversation.count({ where: { accountId: ws.accountId, status: 'HUMAN' } }),
    db.supportTicket.count({ where: { accountId: ws.accountId, status: { not: 'RESOLVED' } } }),
    db.knowledgeGap.count({ where: { accountId: ws.accountId, status: 'OPEN' } }),
    db.user.findUnique({ where: { id: ws.userId }, select: { emailVerifiedAt: true } }),
  ]);
  // only ask when there's a way to send the link
  const askToVerify = !me?.emailVerifiedAt && isConfigured('email');

  return (
    <Providers>
      <AppShell accountName={ws.accountName} userName={ws.name} userEmail={ws.email} staff={isStaff(ws.email)} counts={{ needsPerson, openTickets, openGaps }}>
        {askToVerify && <VerifyBar email={ws.email} />}
        {children}
      </AppShell>
    </Providers>
  );
}
