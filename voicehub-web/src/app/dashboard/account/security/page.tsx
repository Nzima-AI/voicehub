import Link from 'next/link';
import QRCode from 'qrcode';
import { ArrowLeft, ShieldCheck } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { decryptSecret } from '@/lib/secretCrypto';
import { totpUri } from '@/lib/totp';
import { beginTwoStep } from './actions';
import { ConfirmForm, NewCodesForm, TurnOffForm } from './TwoStepForms';

export const dynamic = 'force-dynamic';

/** Two-step sign-in with an authenticator app, for the signed-in person. */
export default async function SecurityPage() {
  const ws = await getWorkspace();
  const user = await db.user.findUniqueOrThrow({ where: { id: ws.userId } });
  const on = Boolean(user.totpEnabledAt);
  const pendingSecret = !on && user.totpSecret ? decryptSecret(user.totpSecret) : null;
  const qr = pendingSecret ? await QRCode.toDataURL(totpUri(pendingSecret, user.email), { margin: 0, width: 164, color: { dark: '#0b3b3c', light: '#ffffff' } }) : null;

  return (
    <div className="max-w-3xl">
      <Link href="/dashboard/account" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft size={14} />Account</Link>
      <div data-rise className="mb-6 mt-3">
        <h1 className="page-title">Two-step sign-in</h1>
        <p className="page-lead">After your password, VoiceHub asks for a code from an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or 1Password. Someone with only your password can’t get in.</p>
      </div>

      <section data-rise className="panel grid gap-5 p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className={`grid h-10 w-10 place-items-center rounded-full ${on ? 'bg-teal-900 text-white' : 'bg-canvas text-ink-muted'}`}><ShieldCheck size={20} /></span>
          <div>
            <p className="font-medium">{on ? 'On' : pendingSecret ? 'Almost there' : 'Off'}</p>
            <p className="text-sm text-ink-muted">
              {on ? `Since ${user.totpEnabledAt!.toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })}. ${user.recoveryCodes.length} recovery ${user.recoveryCodes.length === 1 ? 'code' : 'codes'} left.`
                : pendingSecret ? 'Scan the code, then type the 6 digits the app shows.' : 'Only your password protects this login.'}
            </p>
          </div>
        </div>

        {!on && !pendingSecret && (
          <form action={beginTwoStep}><button type="submit" className="btn-primary">Set up two-step sign-in</button></form>
        )}

        {pendingSecret && qr && (
          <div className="grid gap-5 sm:grid-cols-[auto_1fr] sm:items-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="QR code to add VoiceHub to your authenticator app" className="vh-qr" />
            <div className="grid gap-4">
              <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-soft">
                <li>Open your authenticator app and add an account.</li>
                <li>Scan this QR code. Can’t scan? Enter this key: <code className="break-all text-xs">{pendingSecret.replace(/(.{4})/g, '$1 ').trim()}</code></li>
                <li>Type the 6-digit code it shows.</li>
              </ol>
              <ConfirmForm />
            </div>
          </div>
        )}

        {on && (
          <div className="grid gap-6 border-t border-line pt-5">
            <div className="grid gap-2">
              <h2 className="panel-title">Recovery codes</h2>
              <p className="text-sm text-ink-muted">Running low, or lost them? Make a new set; the old ones stop working.</p>
              <NewCodesForm />
            </div>
            <div className="grid gap-2">
              <h2 className="panel-title">Turn off</h2>
              <p className="text-sm text-ink-muted">Your login goes back to needing only your password.</p>
              <TurnOffForm />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
