'use server';

import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { logActivity } from '@/lib/activity';
import { encryptSecret, decryptSecret } from '@/lib/secretCrypto';
import { newTotpSecret, verifyTotp, newRecoveryCodes } from '@/lib/totp';
import { checkRateLimit } from '@/lib/rateLimit';

export interface TwoStepResult { ok?: string; error?: string; codes?: string[] }
const PATH = '/dashboard/account/security';

async function me() {
  const w = await getWorkspace();
  const user = await db.user.findUniqueOrThrow({ where: { id: w.userId } });
  return { w, user };
}

/** Step 1: a new secret to scan. Nothing changes at sign-in until a code confirms it. */
export async function beginTwoStep() {
  const { user } = await me();
  if (user.totpEnabledAt) return;
  await db.user.update({ where: { id: user.id }, data: { totpSecret: encryptSecret(newTotpSecret()) } });
  revalidatePath(PATH);
}

async function codeMatches(userId: string, secret: string | null, code: string) {
  if (!(await checkRateLimit(`totp_check:${userId}`, { limit: 10, windowMs: 15 * 60 * 1000 })).allowed) return false;
  return Boolean(secret) && verifyTotp(decryptSecret(secret!), code);
}

/** Step 2: the first code from the app switches it on and returns recovery codes, once. */
export async function confirmTwoStep(_: TwoStepResult, form: FormData): Promise<TwoStepResult> {
  const { w, user } = await me();
  if (user.totpEnabledAt) return { error: 'Two-step sign-in is already on.' };
  if (!(await codeMatches(user.id, user.totpSecret, String(form.get('code') ?? '')))) return { error: 'That code didn’t match. Check the time on your phone and use the newest code.' };
  const { codes, hashes } = newRecoveryCodes();
  await db.user.update({ where: { id: user.id }, data: { totpEnabledAt: new Date(), recoveryCodes: hashes } });
  await logActivity(w.accountId, w.email, 'two_step_on', {});
  // no revalidate here: the page keeps this form, with the codes, until they press "I've saved them"
  return { ok: 'Two-step sign-in is on.', codes };
}

export async function newCodes(_: TwoStepResult, form: FormData): Promise<TwoStepResult> {
  const { w, user } = await me();
  if (!user.totpEnabledAt) return { error: 'Turn on two-step sign-in first.' };
  if (!(await codeMatches(user.id, user.totpSecret, String(form.get('code') ?? '')))) return { error: 'That code didn’t match.' };
  const { codes, hashes } = newRecoveryCodes();
  await db.user.update({ where: { id: user.id }, data: { recoveryCodes: hashes } });
  await logActivity(w.accountId, w.email, 'recovery_codes_replaced', {});
  return { ok: 'New recovery codes. The old ones no longer work.', codes };
}

export async function turnOffTwoStep(_: TwoStepResult, form: FormData): Promise<TwoStepResult> {
  const { w, user } = await me();
  if (!(await bcrypt.compare(String(form.get('password') ?? ''), user.passwordHash))) return { error: 'Your password is incorrect.' };
  await db.user.update({ where: { id: user.id }, data: { totpSecret: null, totpEnabledAt: null, recoveryCodes: [] } });
  await logActivity(w.accountId, w.email, 'two_step_off', {});
  revalidatePath(PATH);
  return { ok: 'Two-step sign-in is off.' };
}
