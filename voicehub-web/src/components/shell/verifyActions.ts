'use server';

import { getWorkspace } from '@/lib/workspace';
import { checkRateLimit } from '@/lib/rateLimit';
import { sendVerificationEmail } from '@/lib/verifyEmail';

export async function resendVerification(): Promise<string> {
  const w = await getWorkspace();
  if (!(await checkRateLimit(`verify_email:${w.userId}`, { limit: 3, windowMs: 60 * 60 * 1000 })).allowed) return 'You’ve asked for a few links already. Check your inbox and spam folder.';
  return (await sendVerificationEmail(w.userId)) ? `Sent. Open the link we emailed to ${w.email}.` : 'We couldn’t send it right now. Try again later.';
}
