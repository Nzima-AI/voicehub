import { db } from './db';
import { sendEmail } from './email';
import { appUrl, createVerifyToken, VERIFY_TTL_DAYS } from './signedLinks';

/** Emails a confirmation link. False when email isn't connected or the user is already confirmed. */
export async function sendVerificationEmail(userId: string) {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.emailVerifiedAt) return false;
  const link = `${appUrl()}/verify/${createVerifyToken(user.id, user.email)}`;
  return sendEmail({
    to: user.email,
    subject: 'Confirm your email for VoiceHub',
    text: `Confirm this is your email address so alerts and password resets reach you:\n\n${link}\n\nThe link works for ${VERIFY_TTL_DAYS} days. If you didn’t sign up for VoiceHub, ignore this email.`,
  });
}
