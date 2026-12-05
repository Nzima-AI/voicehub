'use client';

import { useFormState } from 'react-dom';
import { Buildings, EnvelopeSimple, LockSimple, WarningCircle } from '@phosphor-icons/react';
import { AuthEyebrow, AuthField, AuthFacts, AuthRise, AuthSubmit } from '@/components/AuthUi';
import { signUp, type SignUpState } from './actions';

export default function SignUpForm() {
  const [state, action] = useFormState<SignUpState, FormData>(signUp, {});
  return (
    <AuthRise>
      <AuthEyebrow>Free trial · no card needed</AuthEyebrow>
      <h1 data-auth-rise className="mt-6 text-[40px] font-normal leading-[1.05] tracking-[-0.04em] text-[#eef4f2]">
        Create your <span className="bg-[linear-gradient(100deg,#f7b27a,#f2924a_45%,#e0703a)] bg-clip-text text-transparent">VoiceHub</span> account
      </h1>
      <p data-auth-rise className="mt-3 text-[15.5px] leading-relaxed text-white/60">Build an agent and try it in your browser straight away.</p>

      <form action={action} className="mt-9 space-y-5">
        <AuthField label="Business name" name="businessName" icon={Buildings} autoComplete="organization" />
        <AuthField label="Work email" name="email" type="email" icon={EnvelopeSimple} autoComplete="email" />
        <AuthField label="Password" name="password" type="password" icon={LockSimple} autoComplete="new-password" minLength={8} meter hint="8+ characters" />
        {state.error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-[#ff8a72]/[0.08] px-3.5 py-3 text-[13.5px] text-[#ffb4a5] shadow-[inset_0_0_0_1px_rgba(255,138,114,.25)]">
            <WarningCircle size={17} className="mt-px shrink-0" />{state.error}
          </p>
        )}
        <AuthSubmit busyText="Creating your account…">Start free trial</AuthSubmit>
        <p data-auth-rise className="text-[12.5px] leading-relaxed text-white/45">
          By creating an account you agree to the <a href="/terms" className="text-white/70 underline decoration-white/25 underline-offset-4 hover:text-white">Terms</a> and <a href="/privacy" className="text-white/70 underline decoration-white/25 underline-offset-4 hover:text-white">Privacy policy</a>.
        </p>
      </form>

      <AuthFacts items={['Billed in Rand', 'Set up in minutes', 'A person when it matters']} />
    </AuthRise>
  );
}
