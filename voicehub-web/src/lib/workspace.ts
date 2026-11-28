import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { AccountRole } from '@prisma/client';
import { authOptions } from './auth';
import { hasRole } from './rbac';

/**
 * The signed-in person and the account they are working in, for dashboard
 * pages and server actions. Redirects to sign-in when there is no session.
 */
export async function getWorkspace() {
  const session = await getServerSession(authOptions);
  if (!session) redirect('/signin');
  const accountId: string = (session as any).activeAccountId;
  const active = (session as any).accounts?.find((a: any) => a.accountId === accountId);
  const role: AccountRole | undefined = active?.role;
  return {
    accountId,
    accountName: (active?.accountName as string) ?? 'Your account',
    role,
    email: session.user?.email ?? null,
    name: session.user?.name ?? null,
    can: (minimum: AccountRole) => hasRole(role, minimum),
  };
}
