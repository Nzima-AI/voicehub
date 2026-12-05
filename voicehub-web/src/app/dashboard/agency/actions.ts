'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { logActivity } from '@/lib/activity';

export interface ClientResult { ok?: string; error?: string; accountId?: string }

/** An owner turns their workspace into an agency that can run client workspaces. */
export async function becomeAgency() {
  const w = await getWorkspace();
  if (w.role !== 'OWNER') throw new Error('Only an owner can turn on agency mode.');
  await db.account.update({ where: { id: w.accountId }, data: { isAgency: true } });
  await logActivity(w.accountId, w.email, 'agency_on', {});
  revalidatePath('/dashboard/agency');
}

/**
 * A new client workspace under this agency, on a free trial. The agency's
 * owners and admins join it as owners and admins, so the whole agency team
 * can open it from the switcher.
 */
export async function createClient(_: ClientResult, form: FormData): Promise<ClientResult> {
  const w = await getWorkspace();
  if (!w.can('ADMIN')) return { error: 'Only an owner or admin of the agency can add clients.' };
  const agency = await db.account.findUnique({ where: { id: w.accountId } });
  if (!agency?.isAgency) return { error: 'Turn on agency mode first.' };
  const name = String(form.get('name') ?? '').trim().slice(0, 80);
  if (!name) return { error: 'Give the client’s business name.' };
  if (await db.account.count({ where: { parentAccountId: agency.id } }) >= 200) return { error: 'You’ve reached 200 client workspaces. Email us to raise the limit.' };

  const team = await db.accountUser.findMany({ where: { accountId: agency.id, role: { in: ['OWNER', 'ADMIN'] } } });
  const client = await db.$transaction(async (tx) => {
    const account = await tx.account.create({ data: { name, parentAccountId: agency.id } });
    await tx.accountUser.createMany({ data: team.map((m) => ({ accountId: account.id, userId: m.userId, role: m.role })) });
    await tx.subscription.create({ data: { accountId: account.id, plan: 'STARTER', status: 'TRIALING' } });
    return account;
  });
  await logActivity(agency.id, w.email, 'agency_client_created', { client: name });
  await logActivity(client.id, w.email, 'agency_client_created', { agency: agency.name });
  revalidatePath('/dashboard/agency');
  return { ok: `${name} is ready.`, accountId: client.id };
}
