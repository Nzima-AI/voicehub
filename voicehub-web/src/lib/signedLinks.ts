import crypto from 'crypto';
import { AccountRole } from '@prisma/client';

/**
 * Invite and password-reset links as signed, expiring tokens, so neither
 * needs its own table. Signed with NEXTAUTH_SECRET (HMAC SHA-256).
 *
 * A reset token also carries a fingerprint of the user's current password
 * hash: once the password changes, every earlier reset link stops working.
 */
const SECRET = () => {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('NEXTAUTH_SECRET is not set; signed links cannot be created or checked.');
  return secret;
};

const b64 = (value: string) => Buffer.from(value).toString('base64url');
const unb64 = (value: string) => Buffer.from(value, 'base64url').toString('utf8');
const sign = (body: string) => crypto.createHmac('sha256', SECRET()).update(body).digest('base64url');

function encode(payload: Record<string, unknown>): string {
  const body = b64(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

function decode<T>(token: string, kind: string): T | null {
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;
  const expected = sign(body);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(unb64(body));
    if (payload.kind !== kind || typeof payload.exp !== 'number' || payload.exp < Date.now()) return null;
    return payload as T;
  } catch {
    return null;
  }
}

const DAY = 86_400_000;
export const INVITE_TTL_DAYS = 7;
export const RESET_TTL_HOURS = 2;

export interface InvitePayload { kind: 'invite'; accountId: string; role: AccountRole; invitedBy: string; exp: number }
export interface ResetPayload { kind: 'reset'; userId: string; fp: string; exp: number }

export function createInviteToken(accountId: string, role: AccountRole, invitedBy: string) {
  return encode({ kind: 'invite', accountId, role, invitedBy, exp: Date.now() + INVITE_TTL_DAYS * DAY });
}
export const readInviteToken = (token: string) => decode<InvitePayload>(token, 'invite');

export const passwordFingerprint = (passwordHash: string) =>
  crypto.createHash('sha256').update(passwordHash).digest('base64url').slice(0, 16);

export function createResetToken(userId: string, passwordHash: string) {
  return encode({ kind: 'reset', userId, fp: passwordFingerprint(passwordHash), exp: Date.now() + RESET_TTL_HOURS * 3_600_000 });
}
export const readResetToken = (token: string) => decode<ResetPayload>(token, 'reset');

export const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export const VERIFY_TTL_DAYS = 3;
export interface VerifyPayload { kind: 'verify'; userId: string; email: string; exp: number }
/** Confirms an address: it stops working if the login's email changes before it's opened. */
export function createVerifyToken(userId: string, email: string) {
  return encode({ kind: 'verify', userId, email, exp: Date.now() + VERIFY_TTL_DAYS * DAY });
}
export const readVerifyToken = (token: string) => decode<VerifyPayload>(token, 'verify');

export interface OAuthStatePayload { kind: 'oauth'; accountId: string; userId: string; exp: number }
/** Carries the workspace through an OAuth round trip; valid for 15 minutes. */
export const createOAuthState = (accountId: string, userId: string) => encode({ kind: 'oauth', accountId, userId, exp: Date.now() + 15 * 60_000 });
export const readOAuthState = (token: string) => decode<OAuthStatePayload>(token, 'oauth');
