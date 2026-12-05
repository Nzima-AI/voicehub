'use client';

import Link from 'next/link';
import { useFormState } from 'react-dom';
import { LockSimple, WarningCircle } from '@phosphor-icons/react';
import { AuthEyebrow, AuthField, AuthRise, AuthSubmit } from '@/components/AuthUi';
import { resetPassword } from '../../links/actions';

export default function ResetPage({ params }: { params: { token: string } }) {
  const [state, action] = useFormState(resetPassword.bind(null, params.token), {});

  if (state.ok) {
    return (
      <AuthRise>
        <AuthEyebrow>Password changed</AuthEyebrow>
        <h1 data-auth-rise className="mt-6 text-[40px] font-normal leading-[1.05] tracking-[-0.04em] text-[#eef4f2]">You’re all set</h1>
        <p data-auth-rise className="mt-3 text-[15.5px] leading-relaxed text-white/60">Sign in with your new password.</p>
        <Link data-auth-rise href="/signin?reset=1" className="btn-accent mt-8 inline-flex">Sign in</Link>
      </AuthRise>
    );
  }

  return (
    <AuthRise>
      <AuthEyebrow>Password help</AuthEyebrow>
      <h1 data-auth-rise className="mt-6 text-[40px] font-normal leading-[1.05] tracking-[-0.04em] text-[#eef4f2]">Choose a new password</h1>
      <p data-auth-rise className="mt-3 text-[15.5px] leading-relaxed text-white/60">At least 8 characters. This link works once.</p>
      <form action={action} className="mt-9 space-y-5">
        <AuthField label="New password" name="password" type="password" icon={LockSimple} autoComplete="new-password" minLength={8} meter hint="8+ characters" />
        <AuthField label="Repeat it" name="confirm" type="password" icon={LockSimple} autoComplete="new-password" minLength={8} />
        {state.error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-[#ff8a72]/[0.08] px-3.5 py-3 text-[13.5px] text-[#ffb4a5] shadow-[inset_0_0_0_1px_rgba(255,138,114,.25)]">
            <WarningCircle size={17} className="mt-px shrink-0" />{state.error}
          </p>
        )}
        <AuthSubmit busyText="Saving…">Set new password</AuthSubmit>
      </form>
    </AuthRise>
  );
}
