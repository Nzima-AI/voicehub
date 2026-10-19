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
    <main className="mx-auto max-w-sm px-6 py-24">
      <h1 className="text-2xl font-bold text-teal-900 mb-6">Create your VoiceHub account</h1>
      <form action={signUp} className="space-y-4">
        <input
          name="businessName" required placeholder="Business name"
          className="w-full border border-slate-300 rounded-md px-3 py-2"
        />
        <input
          name="email" type="email" required placeholder="Email"
          className="w-full border border-slate-300 rounded-md px-3 py-2"
        />
        <input
          name="password" type="password" required placeholder="Password" minLength={8}
          className="w-full border border-slate-300 rounded-md px-3 py-2"
        />
        <button type="submit" className="w-full bg-orange-500 text-white rounded-md py-2 font-medium">
          Start free trial
        </button>
      </form>
    </main>
  );
}
