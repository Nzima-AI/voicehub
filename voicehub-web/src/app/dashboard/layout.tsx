import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import DashboardNav from '@/components/DashboardNav';
import Providers from '@/components/Providers';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect('/signin');

  const activeAccount = (session as any).accounts?.find(
    (a: any) => a.accountId === (session as any).activeAccountId
  );

  return (
    <Providers>
      <div className="min-h-screen flex">
        <DashboardNav accountName={activeAccount?.accountName ?? 'Your account'} />
        <main className="flex-1 p-8">{children}</main>
      </div>
    </Providers>
  );
}
