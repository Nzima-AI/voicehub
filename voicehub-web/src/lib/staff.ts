import { notFound } from 'next/navigation';
import { getWorkspace } from './workspace';

/** Our own team (VoiceHub staff), listed by email in PLATFORM_STAFF_EMAILS. */
export function staffEmails() {
  return (process.env.PLATFORM_STAFF_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export const isStaff = (email: string | null | undefined) => !!email && staffEmails().includes(email.toLowerCase());

/** For staff pages and actions: anyone else gets a plain 404, so the page's existence isn't advertised. */
export async function requireStaff() {
  const ws = await getWorkspace();
  if (!isStaff(ws.email)) notFound();
  return ws;
}
