'use server';

import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import bcrypt from 'bcryptjs';
import { db } from '@/lib/db';
import { sendVerificationEmail } from '@/lib/verifyEmail';
import { checkRateLimit } from '@/lib/rateLimit';

export interface SignUpState {
  error?: string;
}

/** Creates the user, their account (as owner) and a Starter trial; errors come back to the form. */
export async function signUp(_prev: SignUpState, formData: FormData): Promise<SignUpState> {
  const sourceIp = headers().get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const rateCheck = await checkRateLimit(`signup_ip:${sourceIp}`, { limit: 5, windowMs: 60 * 60 * 1000 });
  if (!rateCheck.allowed) {
    return { error: 'Too many sign-up attempts from this network. Please try again in an hour.' };
  }

  const businessName = String(formData.get('businessName') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');

  if (!businessName || !email || !password) return { error: 'Fill in your business name, email and a password.' };
  if (password.length < 8) return { error: 'Use a password of at least 8 characters.' };

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return { error: 'An account with this email already exists. Sign in instead.' };

  const passwordHash = await bcrypt.hash(password, 10);

  const userId = await db.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { email, passwordHash } });
    const account = await tx.account.create({ data: { name: businessName } });
    await tx.accountUser.create({
      data: { accountId: account.id, userId: user.id, role: 'OWNER' },
    });
    await tx.subscription.create({
      data: { accountId: account.id, plan: 'STARTER', status: 'TRIALING' },
    });
    return user.id;
  });
  await sendVerificationEmail(userId).catch(() => false);

  redirect('/signin?created=1');
}
