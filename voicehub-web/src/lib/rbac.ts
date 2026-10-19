import { AccountRole } from '@prisma/client';

const ROLE_RANK: Record<AccountRole, number> = {
  VIEWER: 0,
  AGENT_MANAGER: 1,
  ADMIN: 2,
  OWNER: 3,
};

/** True if `role` meets or exceeds `minimumRole` (OWNER > ADMIN > AGENT_MANAGER > VIEWER). */
export function hasRole(role: AccountRole | undefined, minimumRole: AccountRole): boolean {
  if (!role) return false;
  return ROLE_RANK[role] >= ROLE_RANK[minimumRole];
}

/** Finds the caller's role on a specific account from their session's accounts list. */
export function getRoleForAccount(
  sessionAccounts: { accountId: string; role: AccountRole }[] | undefined,
  accountId: string
): AccountRole | undefined {
  return sessionAccounts?.find((a) => a.accountId === accountId)?.role;
}
