'use client';

import Link from 'next/link';
import { useFormState } from 'react-dom';
import { CheckCircle, EnvelopeSimple, WarningCircle } from '@phosphor-icons/react';
import { AuthEyebrow, AuthField, AuthFacts, AuthRise, AuthSubmit } from '@/components/AuthUi';
import { requestReset } from '../links/actions';

export default function ForgotPage() {
  const [state, action] = useFormState(requestReset, {});
  return (
    <AuthRise>
      <AuthEyebrow>Password help</AuthEyebrow>
      <h1 data-auth-rise className="mt-6 text-[40px] font-normal leading-[1.05] tracking-[-0.04em] text-[#eef4f2]">Reset your password</h1>
      <p data-auth-rise className="mt-3 text-[15.5px] leading-relaxed text-white/60">
        Enter the email you sign in with and we’ll send a link to set a new password.
      </p>

      {state.ok ? (
        <p data-auth-rise role="status" className="mt-8 flex items-start gap-2 rounded-xl bg-orange-500/[0.08] px-3.5 py-3 text-[13.5px] text-[#f7c59c] shadow-[inset_0_0_0_1px_rgba(242,146,74,.25)]">
          <CheckCircle size={17} weight="fill" className="mt-px shrink-0 text-orange-500" />{state.message}
        </p>
      ) : (
        <form action={action} className="mt-9 space-y-5">
          <AuthField label="Email" name="email" type="email" icon={EnvelopeSimple} autoComplete="email" />
          {state.error && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-[#ff8a72]/[0.08] px-3.5 py-3 text-[13.5px] text-[#ffb4a5] shadow-[inset_0_0_0_1px_rgba(255,138,114,.25)]">
              <WarningCircle size={17} className="mt-px shrink-0" />{state.error}
            </p>
          )}
          <AuthSubmit busyText="Sending…">Send reset link</AuthSubmit>
        </form>
      )}

      <p data-auth-rise className="mt-6 text-sm text-white/55">
        Remembered it? <Link href="/signin" className="text-white underline decoration-white/30 underline-offset-4 hover:decoration-white">Sign in</Link>
      </p>
      <AuthFacts items={['Links work for 2 hours', 'Each link works once', 'An admin can also send you one']} />
    </AuthRise>
  );
}
