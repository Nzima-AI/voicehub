import Link from 'next/link';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import bcrypt from 'bcryptjs';
import { db } from '@/lib/db';
import { checkRateLimit } from '@/lib/rateLimit';

async function signUp(formData: FormData) {
  'use server';

  const sourceIp = headers().get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const rateCheck = await checkRateLimit(`signup_ip:${sourceIp}`, { limit: 5, windowMs: 60 * 60 * 1000 });
  if (!rateCheck.allowed) {
    throw new Error('Too many signup attempts from this network — please try again later.');
  }

  const businessName = String(formData.get('businessName') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');

  if (!businessName || !email || !password) {
    throw new Error('All fields are required.');
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    throw new Error('An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(password, 10);

  await db.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { email, passwordHash } });
    const account = await tx.account.create({ data: { name: businessName } });
    await tx.accountUser.create({
      data: { accountId: account.id, userId: user.id, role: 'OWNER' },
    });
    await tx.subscription.create({
      data: { accountId: account.id, plan: 'STARTER', status: 'TRIALING' },
    });
  });

  redirect('/signin?created=1');
}

export default function SignUpPage() {
  return (
    <main>
      <h1 className="page-title">Create your VoiceHub account</h1>
      <p className="page-lead">Free trial, no card needed. You can build an agent and try it in the browser straight away.</p>
      <form action={signUp} className="mt-8 space-y-4">
        <Field label="Business name"><input name="businessName" required autoComplete="organization" className="h-11 w-full border px-3.5" /></Field>
        <Field label="Work email"><input name="email" type="email" required autoComplete="email" className="h-11 w-full border px-3.5" /></Field>
        <Field label="Password" hint="At least 8 characters."><input name="password" type="password" required minLength={8} autoComplete="new-password" className="h-11 w-full border px-3.5" /></Field>
        <button type="submit" className="btn-accent h-11 w-full">Start free trial</button>
      </form>
      <p className="mt-6 text-sm text-ink-muted">Already have an account? <Link href="/signin" className="link">Sign in</Link></p>
    </main>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}
