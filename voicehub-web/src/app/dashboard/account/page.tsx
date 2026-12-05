import Link from 'next/link';
import { ArrowUpRight, Buildings, ShieldCheck, UserCircle, UsersThree, Warning } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { getTierConfig } from '@/lib/pricing';
import { INVITE_TTL_DAYS } from '@/lib/signedLinks';
import { DangerZone, EmailForm, InviteForm, MemberRow, PasswordForm, ProfileForm, SignOutButton, WorkspaceForm } from './AccountForms';
import { ROLE_OPTIONS } from '@/lib/roles';

export const dynamic = 'force-dynamic';

const STATUS_LABEL = { TRIALING: 'Free trial', ACTIVE: 'Active', PAST_DUE: 'Payment due', CANCELLED: 'Cancelled' } as const;

/** You, your workspace and your team, in one place. */
export default async function AccountPage() {
  const ws = await getWorkspace();
  const [user, members, subscription, counts] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: ws.userId } }),
    db.accountUser.findMany({ where: { accountId: ws.accountId }, include: { user: true }, orderBy: { user: { email: 'asc' } } }),
    db.subscription.findUnique({ where: { accountId: ws.accountId } }),
    Promise.all([
      db.agent.count({ where: { accountId: ws.accountId } }),
      db.phoneNumber.count({ where: { accountId: ws.accountId } }),
    ]),
  ]);
  const isOwner = ws.role === 'OWNER';
  const canManage = ws.can('ADMIN');
  const plan = getTierConfig(subscription?.plan ?? 'STARTER');
  const joined = (d: Date) => d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
  const myRole = ROLE_OPTIONS.find((r) => r.value === ws.role);

  return (
    <div className="vh-account">
      <header className="vh-page-heading mb-6">
        <div><h1>Account</h1><p>You, your workspace and the people in it.</p></div>
        <SignOutButton />
      </header>

      <div className="vh-account-grid">
        <section className="vh-surface vh-account-card" aria-labelledby="you-h">
          <div className="vh-account-head"><span className="vh-account-icon"><UserCircle size={22} /></span><div><h2 id="you-h">You</h2><p>How you appear to your team and how you sign in.</p></div></div>
          <ProfileForm name={user.name ?? ''} />
          <EmailForm email={user.email} />
        </section>

        <section className="vh-surface vh-account-card" aria-labelledby="security-h">
          <div className="vh-account-head"><span className="vh-account-icon"><ShieldCheck size={22} /></span><div><h2 id="security-h">Password</h2><p>At least 8 characters. Changing it cancels any reset links already sent.</p></div></div>
          <PasswordForm />
          <Link href="/dashboard/account/security" className="btn-ghost w-fit">
            Two-step sign-in: {user.totpEnabledAt ? 'on' : 'off'}<ArrowUpRight size={16} />
          </Link>
        </section>

        <section className="vh-surface vh-account-card" aria-labelledby="workspace-h">
          <div className="vh-account-head"><span className="vh-account-icon"><Buildings size={22} /></span><div><h2 id="workspace-h">Workspace</h2><p>Your role here: {myRole?.label}. {myRole?.hint}.</p></div></div>
          <WorkspaceForm name={ws.accountName} canEdit={canManage} />
          <dl className="vh-account-facts">
            <div><dt>Plan</dt><dd>{plan.label}</dd></div>
            <div><dt>Status</dt><dd>{STATUS_LABEL[subscription?.status ?? 'TRIALING']}</dd></div>
            <div><dt>Agents</dt><dd>{counts[0]}</dd></div>
            <div><dt>Numbers</dt><dd>{counts[1]}</dd></div>
          </dl>
          <Link href="/dashboard/billing" className="btn-ghost w-fit">Billing<ArrowUpRight size={16} /></Link>
        </section>

        <section className="vh-surface vh-account-card vh-account-card--wide" aria-labelledby="team-h">
          <div className="vh-account-head"><span className="vh-account-icon"><UsersThree size={22} /></span><div><h2 id="team-h">Team</h2><p>{members.length} {members.length === 1 ? 'person' : 'people'} in {ws.accountName}. Changes take effect straight away.</p></div></div>
          {canManage && <>
            <InviteForm isOwner={isOwner} />
            <p className="vh-account-note">Invite links work for {INVITE_TTL_DAYS} days and for anyone who has them, so send them only to the person you mean. They sign in or create a login, then join.</p>
          </>}
          <ul className="vh-members">
            {members.map((m) => (
              <MemberRow key={m.id} canManage={canManage} isOwner={isOwner}
                member={{ id: m.id, name: m.user.name, email: m.user.email, role: m.role, isYou: m.userId === ws.userId, joined: joined(m.user.createdAt) }} />
            ))}
          </ul>
          <dl className="vh-roles">
            {ROLE_OPTIONS.map((r) => <div key={r.value}><dt>{r.label}</dt><dd>{r.hint}</dd></div>)}
          </dl>
        </section>

        <section className="vh-surface vh-account-card vh-account-card--wide" aria-labelledby="danger-h">
          <div className="vh-account-head"><span className="vh-account-icon vh-account-icon--warn"><Warning size={22} /></span><div><h2 id="danger-h">Leave or delete</h2><p>For when you’re done with this workspace.</p></div></div>
          <DangerZone workspaceName={ws.accountName} isOwner={isOwner} />
        </section>
      </div>
    </div>
  );
}
