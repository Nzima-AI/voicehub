'use client';

import Link from 'next/link';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ShieldCheck, CheckCircle, EnvelopeSimple, LockSimple, WarningCircle } from '@phosphor-icons/react';
import { AuthEyebrow, AuthField, AuthFacts, AuthRise, AuthSubmit } from '@/components/AuthUi';

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}

function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const created = params.get('created') === '1';
  // Only a path inside this app, never another site.
  const nextParam = params.get('next');
  const next = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/dashboard';
  const notice = params.get('reset') === '1' ? 'Password changed. Sign in with your new one.'
    : params.get('joined') === '1' ? 'Your login is ready. Sign in to open the workspace.'
    : params.get('removed') === '1' ? 'You’re no longer part of a workspace. Ask an admin for a new invite link.'
    : created ? 'Your free trial has started.' : null;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await signIn('credentials', { email, password, code, redirect: false });
    if (res?.error) {
      setBusy(false);
      if (res.error === 'TWO_FACTOR_REQUIRED') {
        setNeedsCode(true);
      } else if (res.error === 'TWO_FACTOR_INVALID') {
        setError('That code didn’t work. Use the newest code from your app, or one of your recovery codes.');
      } else {
        setNeedsCode(false);
        setError('That email and password don’t match an account.');
      }
    } else {
      router.push(next);
      router.refresh();
    }
  }

  return (
    <AuthRise>
      <AuthEyebrow>{created ? 'Account created' : 'Welcome back'}</AuthEyebrow>
      <h1 data-auth-rise className="mt-6 text-[40px] font-normal leading-[1.05] tracking-[-0.04em] text-[#eef4f2]">
        Sign in to <span className="bg-[linear-gradient(100deg,#f7b27a,#f2924a_45%,#e0703a)] bg-clip-text text-transparent">VoiceHub</span>
      </h1>
      <p data-auth-rise className="mt-3 text-[15.5px] leading-relaxed text-white/60">
        {created ? 'Your account is ready. Sign in to build your first agent.' : 'Pick up where your agents left off.'}
      </p>

      {notice && (
        <p data-auth-rise className="mt-6 flex items-center gap-2 rounded-xl bg-orange-500/[0.08] px-3.5 py-3 text-[13.5px] text-[#f7c59c] shadow-[inset_0_0_0_1px_rgba(242,146,74,.25)]">
          <CheckCircle size={17} weight="fill" className="shrink-0 text-orange-500" />{notice}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-9 space-y-5" noValidate>
        <AuthField label="Email" name="email" type="email" icon={EnvelopeSimple} autoComplete="email" value={email} onChange={setEmail} />
        <AuthField label="Password" name="password" type="password" icon={LockSimple} autoComplete="current-password" value={password} onChange={setPassword} />
        {needsCode && (
          <AuthField label="Code from your authenticator app" name="code" icon={ShieldCheck} autoComplete="one-time-code" value={code} onChange={setCode}
            hint="Lost your phone? Enter one of your recovery codes instead." />
        )}
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-[#ff8a72]/[0.08] px-3.5 py-3 text-[13.5px] text-[#ffb4a5] shadow-[inset_0_0_0_1px_rgba(255,138,114,.25)]">
            <WarningCircle size={17} className="mt-px shrink-0" />{error}
          </p>
        )}
        <AuthSubmit busy={busy} busyText="Signing you in…">Sign in</AuthSubmit>
      </form>
      <p data-auth-rise className="mt-5 text-sm text-white/55">
        <Link href="/forgot" className="underline decoration-white/25 underline-offset-4 hover:text-white">Forgot your password?</Link>
      </p>

      <AuthFacts items={['Calls, WhatsApp and web chat', 'Handovers in one inbox']} />
    </AuthRise>
  );
}
