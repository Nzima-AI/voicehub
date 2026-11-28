'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';

/**
 * Only relevant for users belonging to more than one Account — mainly
 * reseller/agency staff managing several tenant sub-accounts. Renders
 * nothing for everyone else so it's safe to drop into the nav unconditionally.
 */
export default function AccountSwitcher() {
  const { data: session, update } = useSession();
  const router = useRouter();
  const accounts = (session as any)?.accounts ?? [];
  const activeAccountId = (session as any)?.activeAccountId;

  if (accounts.length < 2) return null;

  async function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    await update({ activeAccountId: e.target.value });
    router.refresh();
  }

  return (
    <select
      value={activeAccountId}
      onChange={handleChange}
      aria-label="Switch workspace"
      className="mt-2 w-full rounded-md border border-white/15 bg-teal-900 px-2 py-1 text-xs text-white"
    >
      {accounts.map((a: any) => (
        <option key={a.accountId} value={a.accountId}>{a.accountName}</option>
      ))}
    </select>
  );
}
