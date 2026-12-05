import Link from 'next/link';
import { db } from '@/lib/db';
import { readVerifyToken } from '@/lib/signedLinks';
import { AuthEyebrow, AuthRise } from '@/components/AuthUi';

export const dynamic = 'force-dynamic';

/** Opening the emailed link confirms the address, as long as the login still uses it. */
export default async function VerifyPage({ params }: { params: { token: string } }) {
  const payload = readVerifyToken(params.token);
  const user = payload ? await db.user.findUnique({ where: { id: payload.userId } }) : null;
  const ok = Boolean(user && payload && user.email === payload.email);
  if (ok && !user!.emailVerifiedAt) await db.user.update({ where: { id: user!.id }, data: { emailVerifiedAt: new Date() } });

  return (
    <AuthRise>
      <AuthEyebrow>Email</AuthEyebrow>
      <h1 data-auth-rise className="mt-6 text-[40px] font-normal leading-[1.05] tracking-[-0.04em] text-[#eef4f2]">
        {ok ? 'Email confirmed' : 'This link has expired'}
      </h1>
      <p data-auth-rise className="mt-3 text-[15.5px] leading-relaxed text-white/60">
        {ok
          ? 'Alerts and password resets will reach you at this address.'
          : 'Confirmation links work for three days, and only for the address they were sent to. Send a new one from the bar at the top of your dashboard.'}
      </p>
      <Link data-auth-rise href="/dashboard" className="mt-8 inline-block text-sm text-white/80 underline decoration-white/30 underline-offset-4 hover:text-white">Open the dashboard</Link>
    </AuthRise>
  );
}
