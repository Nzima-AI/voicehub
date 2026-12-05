'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useFormState } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { EnvelopeSimple, LockSimple, UserCircle, WarningCircle } from '@phosphor-icons/react';
import { AuthEyebrow, AuthField, AuthFacts, AuthRise, AuthSubmit } from '@/components/AuthUi';
import { acceptInvite, joinWithNewLogin } from '../../links/actions';

export default function InviteClient({ token, workspace, role, invitedBy }: { token: string; workspace: string; role: string; invitedBy: string }) {
  const { status, update } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [state, action] = useFormState(joinWithNewLogin.bind(null, token), {});

  async function join() {
    setBusy(true);
    setError(undefined);
    const result = await acceptInvite(token);
    if (result.error || !result.accountId) { setBusy(false); setError(result.error); return; }
    await update({ refresh: true });
    await update({ activeAccountId: result.accountId });
    router.push('/dashboard');
    router.refresh();
  }

  const heading = (
    <>
      <AuthEyebrow>You’re invited</AuthEyebrow>
      <h1 data-auth-rise className="mt-6 text-[40px] font-normal leading-[1.05] tracking-[-0.04em] text-[#eef4f2]">
        Join <span className="bg-[linear-gradient(100deg,#f7b27a,#f2924a_45%,#e0703a)] bg-clip-text text-transparent">{workspace}</span>
      </h1>
      <p data-auth-rise className="mt-3 text-[15.5px] leading-relaxed text-white/60">
        {invitedBy ? `${invitedBy} invited you` : 'You were invited'} to join as {role}.
      </p>
    </>
  );

  const problem = (error || state.error) && (
    <p role="alert" className="flex items-start gap-2 rounded-xl bg-[#ff8a72]/[0.08] px-3.5 py-3 text-[13.5px] text-[#ffb4a5] shadow-[inset_0_0_0_1px_rgba(255,138,114,.25)]">
      <WarningCircle size={17} className="mt-px shrink-0" />{error ?? state.error}
    </p>
  );

  if (status === 'authenticated') {
    return (
      <AuthRise>
        {heading}
        <div className="mt-9 space-y-5">
          {problem}
          <AuthSubmit busy={busy} busyText="Joining…" onClick={join} type="button">Join {workspace}</AuthSubmit>
        </div>
        <AuthFacts items={['Your login stays the same', 'Switch workspaces any time']} />
      </AuthRise>
    );
  }

  if (state.ok) {
    return (
      <AuthRise>
        <AuthEyebrow>Login created</AuthEyebrow>
        <h1 data-auth-rise className="mt-6 text-[40px] font-normal leading-[1.05] tracking-[-0.04em] text-[#eef4f2]">You’re in {workspace}</h1>
        <p data-auth-rise className="mt-3 text-[15.5px] leading-relaxed text-white/60">Sign in with the email and password you just chose.</p>
        <Link data-auth-rise href="/signin?joined=1" className="btn-accent mt-8 inline-flex">Sign in</Link>
      </AuthRise>
    );
  }

  return (
    <AuthRise>
      {heading}
      <form action={action} className="mt-9 space-y-5">
        <AuthField label="Your name" name="name" icon={UserCircle} autoComplete="name" />
        <AuthField label="Email" name="email" type="email" icon={EnvelopeSimple} autoComplete="email" />
        <AuthField label="Password" name="password" type="password" icon={LockSimple} autoComplete="new-password" minLength={8} meter hint="8+ characters" />
        {problem}
        <AuthSubmit busyText="Creating your login…">Create login and join</AuthSubmit>
      </form>
      <p data-auth-rise className="mt-6 text-sm text-white/55">
        Already have a VoiceHub login?{' '}
        <Link href={`/signin?next=${encodeURIComponent(`/invite/${token}`)}`} className="text-white underline decoration-white/30 underline-offset-4 hover:decoration-white">Sign in to join</Link>
      </p>
    </AuthRise>
  );
}
