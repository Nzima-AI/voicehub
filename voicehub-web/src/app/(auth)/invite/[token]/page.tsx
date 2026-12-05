import Link from 'next/link';
import { db } from '@/lib/db';
import { readInviteToken } from '@/lib/signedLinks';
import { AuthEyebrow, AuthRise } from '@/components/AuthUi';
import InviteClient from './InviteClient';
import Providers from '@/components/Providers';

export const dynamic = 'force-dynamic';

const ROLE = { OWNER: 'an owner', ADMIN: 'an admin', AGENT_MANAGER: 'an agent manager', VIEWER: 'a viewer' } as const;

export default async function InvitePage({ params }: { params: { token: string } }) {
  const invite = readInviteToken(params.token);
  const account = invite ? await db.account.findUnique({ where: { id: invite.accountId }, select: { name: true } }) : null;

  if (!invite || !account) {
    return (
      <AuthRise>
        <AuthEyebrow>Invite</AuthEyebrow>
        <h1 data-auth-rise className="mt-6 text-[40px] font-normal leading-[1.05] tracking-[-0.04em] text-[#eef4f2]">This link has expired</h1>
        <p data-auth-rise className="mt-3 text-[15.5px] leading-relaxed text-white/60">
          Invite links work for seven days. Ask the person who invited you for a new one.
        </p>
        <Link data-auth-rise href="/signin" className="mt-8 inline-block text-sm text-white/80 underline decoration-white/30 underline-offset-4 hover:text-white">Go to sign in</Link>
      </AuthRise>
    );
  }

  return <Providers><InviteClient token={params.token} workspace={account.name} role={ROLE[invite.role]} invitedBy={invite.invitedBy} /></Providers>;
}
