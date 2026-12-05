import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { AccountRole } from '@prisma/client';
import { authOptions } from './auth';
import { hasRole } from './rbac';
import { db } from './db';

/**
 * The signed-in person and the account they are working in, for dashboard
 * pages and server actions. Redirects to sign-in when there is no session.
 */
export async function getWorkspace() {
  const session = await getServerSession(authOptions);
  if (!session) redirect('/signin');
  const userId: string = (session as any).userId;
  const sessionAccounts: { accountId: string }[] = (session as any).accounts ?? [];
  let accountId: string = (session as any).activeAccountId;

  // Membership and role come from the database on every request, so a
  // removed teammate or a changed role takes effect at once, not at next login.
  let membership = userId && accountId
    ? await db.accountUser.findUnique({ where: { accountId_userId: { accountId, userId } }, include: { account: true, user: true } })
    : null;
  if (!membership && userId) {
    membership = await db.accountUser.findFirst({ where: { userId, accountId: { in: sessionAccounts.map((a) => a.accountId) } }, include: { account: true, user: true } })
      ?? await db.accountUser.findFirst({ where: { userId }, include: { account: true, user: true } });
  }
  if (!membership) redirect('/signin?removed=1');
  accountId = membership.accountId;
  const role: AccountRole = membership.role;
  return {
    accountId,
    userId,
    accountName: membership.account.name,
    role,
    email: membership.user.email,
    name: membership.user.name,
    can: (minimum: AccountRole) => hasRole(role, minimum),
  };
}
