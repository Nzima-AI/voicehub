import { isConfigured } from './integrations';

/**
 * Transactional email through Resend's HTTP API. Optional: without
 * RESEND_API_KEY and EMAIL_FROM nothing is sent and callers fall back to
 * links an admin shares by hand.
 */
export async function sendEmail({ to, subject, text }: { to: string; subject: string; text: string }): Promise<boolean> {
  if (!isConfigured('email')) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error('[email] Resend rejected the message:', res.status, await res.text().catch(() => ''));
    return res.ok;
  } catch (err) {
    console.error('[email] send failed:', err);
    return false;
  }
}
