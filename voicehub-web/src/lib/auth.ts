import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { db } from './db';
import { checkRateLimit } from './rateLimit';
import { decryptSecret } from './secretCrypto';
import { verifyTotp, hashRecoveryCode } from './totp';

/**
 * Credentials provider + JWT session strategy. We deliberately don't use the
 * Prisma adapter's database-session mode here — a user can belong to more
 * than one Account (see AccountUser), so the active account is tracked in
 * the JWT/session rather than assumed to be 1:1 with the user row.
 */
export const authOptions: NextAuthOptions = {
  session: { strategy: 'jwt' },
  pages: { signIn: '/signin' },
  providers: [
    CredentialsProvider({
      name: 'Email and password',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
        code: { label: 'Authenticator or recovery code', type: 'text' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials.password) return null;
        const email = credentials.email.toLowerCase();

        // Rate-limited by email, not IP — NextAuth v4's authorize() doesn't
        // reliably expose the caller's IP across deployment targets, and
        // limiting by email is exactly what actually blunts a credential-
        // stuffing/brute-force attempt against one account regardless of
        // how many IPs it's coming from. 10 attempts per 15 minutes is
        // generous enough for a real user who mistyped their password a
        // few times, tight enough to make brute-forcing impractical.
        const rateCheck = await checkRateLimit(`login_attempt:${email}`, { limit: 10, windowMs: 15 * 60 * 1000 });
        if (!rateCheck.allowed) return null;

        const user = await db.user.findUnique({
          where: { email },
          include: { accounts: { include: { account: true } } },
        });
        if (!user) return null;

        const valid = await bcrypt.compare(credentials.password, user.passwordHash);
        if (!valid) return null;

        // Two-step sign-in: the error names tell the form to ask for a code.
        if (user.totpEnabledAt && user.totpSecret) {
          const code = (credentials.code ?? '').trim();
          if (!code) throw new Error('TWO_FACTOR_REQUIRED');
          if (!verifyTotp(decryptSecret(user.totpSecret), code)) {
            const hash = hashRecoveryCode(code);
            if (!user.recoveryCodes.includes(hash)) throw new Error('TWO_FACTOR_INVALID');
            // a recovery code works once
            await db.user.update({ where: { id: user.id }, data: { recoveryCodes: user.recoveryCodes.filter((h) => h !== hash) } });
          }
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name ?? undefined,
          accounts: user.accounts.map((au) => ({
            accountId: au.accountId,
            accountName: au.account.name,
            role: au.role,
          })),
        } as any;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.userId = (user as any).id;
        token.email = (user as any).email;
        token.accounts = (user as any).accounts;
        // Default to the first account on login; the dashboard lets a user
        // with multiple accounts (e.g. reseller staff) switch active account.
        token.activeAccountId = (user as any).accounts?.[0]?.accountId;
      }

      // Memberships and roles are re-read on every session load, so removing a
      // teammate or changing a role takes effect on their very next request,
      // in pages, server actions and API routes alike.
      if (!user && token.userId) {
        const memberships = await db.accountUser.findMany({ where: { userId: token.userId as string }, include: { account: true } });
        token.accounts = memberships.map((au) => ({ accountId: au.accountId, accountName: au.account.name, role: au.role }));
        if (!memberships.some((m) => m.accountId === token.activeAccountId)) token.activeAccountId = memberships[0]?.accountId;
      }

      // Fired by the client's `useSession().update({ activeAccountId })` —
      // see components/AccountSwitcher.tsx. Only accept a switch to an
      // account this user actually belongs to; never trust the client blindly.
      if (trigger === 'update' && session?.activeAccountId) {
        const allowed = (token.accounts as any[])?.some((a) => a.accountId === session.activeAccountId);
        if (allowed) token.activeAccountId = session.activeAccountId;
      }

      return token;
    },
    async session({ session, token }) {
      (session as any).userId = token.userId;
      (session as any).email = token.email;
      (session as any).accounts = token.accounts;
      (session as any).activeAccountId = token.activeAccountId;
      return session;
    },
  },
};
