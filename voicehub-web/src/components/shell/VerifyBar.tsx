'use client';

import { useState, useTransition } from 'react';
import { EnvelopeSimple } from '@phosphor-icons/react';
import { resendVerification } from './verifyActions';

/** Asks the signed-in person to confirm their email, with a button to send the link again. */
export default function VerifyBar({ email }: { email: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="vh-verify-bar" role="status">
      <EnvelopeSimple size={18} className="shrink-0" />
      <p>{message ?? <>Confirm <b>{email}</b> so alerts and password resets reach you.</>}</p>
      {!message && (
        <button type="button" disabled={pending} onClick={() => start(async () => setMessage(await resendVerification()))}>
          {pending ? 'Sending…' : 'Send the link again'}
        </button>
      )}
    </div>
  );
}
