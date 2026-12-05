import { AccountRole } from '@prisma/client';
import { db } from './db';
import { hasRole } from './rbac';
import { sendEmail } from './email';
import { appUrl } from './signedLinks';

/**
 * Tells the people who can act on something: one in-app notification each,
 * plus an email to those who keep email alerts on (when email is connected).
 * Never throws, so an alert can't break the action that raised it.
 */
export async function notifyTeam({
  accountId, kind, title, body, href, minRole = 'AGENT_MANAGER', email = true,
}: {
  accountId: string;
  kind: 'handover' | 'sla' | 'usage' | 'billing' | 'gap';
  title: string;
  body?: string;
  href?: string;
  minRole?: AccountRole;
  email?: boolean;
}) {
  try {
    const members = (await db.accountUser.findMany({ where: { accountId }, include: { user: true } }))
      .filter((m) => hasRole(m.role, minRole));
    if (!members.length) return;
    await db.notification.createMany({
      data: members.map((m) => ({ accountId, userId: m.userId, kind, title, body: body ?? null, href: href ?? null })),
    });
    if (email) {
      const link = href ? `${appUrl()}${href}` : `${appUrl()}/dashboard`;
      await Promise.all(members.filter((m) => m.notifyEmail).map((m) => sendEmail({
        to: m.user.email,
        subject: title,
        text: `${body ? `${body}\n\n` : ''}Open it in VoiceHub: ${link}\n\nYou get these because email alerts are on for you. Turn them off under Account and team.`,
      })));
    }
  } catch (err) {
    console.error('[notify] could not notify the team:', err);
  }
}
