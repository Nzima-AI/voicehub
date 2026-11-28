'use client';

import Link from 'next/link';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { CircleNotch } from '@phosphor-icons/react';

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}

function SignInForm() {
  const router = useRouter();
  const created = useSearchParams().get('created') === '1';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await signIn('credentials', { email, password, redirect: false });
    setBusy(false);
    if (res?.error) setError('That email and password don’t match an account.');
    else router.push('/dashboard');
  }

  return (
    <main>
      <h1 className="page-title">Sign in to VoiceHub</h1>
      <p className="page-lead">{created ? 'Your account is ready. Sign in to build your first agent.' : 'Welcome back.'}</p>
      <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Email</span>
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 w-full border px-3.5" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Password</span>
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 w-full border px-3.5" />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="btn-primary h-11 w-full disabled:opacity-70">
          {busy && <CircleNotch size={16} className="animate-spin" />}Sign in
        </button>
      </form>
      <p className="mt-6 text-sm text-ink-muted">New to VoiceHub? <Link href="/signup" className="link">Start free trial</Link></p>
    </main>
  );
}
