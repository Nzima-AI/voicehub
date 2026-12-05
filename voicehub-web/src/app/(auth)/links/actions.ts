'use server';

import bcrypt from 'bcryptjs';
import { headers } from 'next/headers';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { sendVerificationEmail } from '@/lib/verifyEmail';
import { checkRateLimit } from '@/lib/rateLimit';
import { logActivity } from '@/lib/activity';
import { sendEmail } from '@/lib/email';
import { isConfigured } from '@/lib/integrations';
import { appUrl, createResetToken, passwordFingerprint, readInviteToken, readResetToken, RESET_TTL_HOURS } from '@/lib/signedLinks';

export interface LinkResult { ok?: boolean; error?: string; message?: string; accountId?: string }

/* ---------- invites ---------- */

export async function acceptInvite(token: string): Promise<LinkResult> {
  const session = await getServerSession(authOptions);
  const userId = (session as any)?.userId as string | undefined;
  if (!userId) return { error: 'Sign in first.' };
  const invite = readInviteToken(token);
  if (!invite) return { error: 'This invite link has expired or isn’t valid. Ask for a new one.' };
  const account = await db.account.findUnique({ where: { id: invite.accountId } });
  if (!account) return { error: 'That workspace no longer exists.' };
  const existing = await db.accountUser.findUnique({ where: { accountId_userId: { accountId: account.id, userId } } });
  if (!existing) {
    await db.accountUser.create({ data: { accountId: account.id, userId, role: invite.role } });
    await logActivity(account.id, session?.user?.email ?? null, 'member_joined', { role: invite.role.toLowerCase() });
  }
  return { ok: true, accountId: account.id };
}

export async function joinWithNewLogin(token: string, _: LinkResult, form: FormData): Promise<LinkResult> {
  const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  if (!(await checkRateLimit(`invite_signup:${ip}`, { limit: 10, windowMs: 60 * 60 * 1000 })).allowed) return { error: 'Too many attempts. Try again in a little while.' };
  const invite = readInviteToken(token);
  if (!invite) return { error: 'This invite link has expired or isn’t valid. Ask for a new one.' };
  const name = String(form.get('name') ?? '').trim().slice(0, 80);
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  if (!name || !email) return { error: 'Add your name and email.' };
  if (password.length < 8) return { error: 'Use at least 8 characters for your password.' };
  if (await db.user.findUnique({ where: { email } })) return { error: 'That email already has a login. Sign in instead, then open this link again.' };
  const account = await db.account.findUnique({ where: { id: invite.accountId } });
  if (!account) return { error: 'That workspace no longer exists.' };
  const user = await db.user.create({
    data: { email, name, passwordHash: await bcrypt.hash(password, 12), accounts: { create: { accountId: account.id, role: invite.role } } },
  });
  await sendVerificationEmail(user.id).catch(() => false);
  await logActivity(account.id, email, 'member_joined', { role: invite.role.toLowerCase() });
  return { ok: true };
}

/* ---------- password reset ---------- */

export async function requestReset(_: LinkResult, form: FormData): Promise<LinkResult> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  if (!(await checkRateLimit(`reset_request:${ip}`, { limit: 5, windowMs: 60 * 60 * 1000 })).allowed) return { error: 'Too many requests. Try again in a little while.' };
  if (!isConfigured('email')) return { error: 'Email isn’t switched on yet. Ask an owner or admin of your workspace for a reset link from Account and team.' };
  const user = email ? await db.user.findUnique({ where: { email } }) : null;
  if (user) {
    const link = `${appUrl()}/reset/${createResetToken(user.id, user.passwordHash)}`;
    await sendEmail({
      to: user.email,
      subject: 'Reset your VoiceHub password',
      text: `Someone asked to reset the password for this VoiceHub login.\n\nSet a new password here (the link works for ${RESET_TTL_HOURS} hours):\n${link}\n\nIf this wasn't you, you can ignore this email; your password stays the same.`,
    });
  }
  // The same answer either way, so this can't be used to find out who has a login.
  return { ok: true, message: 'If that email has a VoiceHub login, a reset link is on its way. Check your inbox.' };
}

export async function resetPassword(token: string, _: LinkResult, form: FormData): Promise<LinkResult> {
  const reset = readResetToken(token);
  if (!reset) return { error: 'This reset link has expired or isn’t valid. Ask for a new one.' };
  const password = String(form.get('password') ?? '');
  const confirm = String(form.get('confirm') ?? '');
  if (password.length < 8) return { error: 'Use at least 8 characters.' };
  if (password !== confirm) return { error: 'The passwords don’t match.' };
  const user = await db.user.findUnique({ where: { id: reset.userId }, include: { accounts: true } });
  // The fingerprint no longer matches once the password has changed: each link works once.
  if (!user || passwordFingerprint(user.passwordHash) !== reset.fp) return { error: 'This reset link has already been used. Ask for a new one.' };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(password, 12) } });
  if (user.accounts[0]) await logActivity(user.accounts[0].accountId, user.email, 'password_reset', {});
  return { ok: true };
}
