'use server';

import bcrypt from 'bcryptjs';
import { AccountRole } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { sendVerificationEmail } from '@/lib/verifyEmail';
import { getWorkspace } from '@/lib/workspace';
import { hasRole } from '@/lib/rbac';
import { logActivity } from '@/lib/activity';
import { appUrl, createInviteToken, createResetToken, INVITE_TTL_DAYS, RESET_TTL_HOURS } from '@/lib/signedLinks';

export interface FormResult { ok?: string; error?: string; link?: string }

const ROLES: AccountRole[] = ['OWNER', 'ADMIN', 'AGENT_MANAGER', 'VIEWER'];
const isRole = (value: string): value is AccountRole => (ROLES as string[]).includes(value);

/* ---------- you ---------- */

export async function updateProfile(_: FormResult, form: FormData): Promise<FormResult> {
  const w = await getWorkspace();
  const name = String(form.get('name') ?? '').trim().slice(0, 80);
  if (!name) return { error: 'Add your name.' };
  await db.user.update({ where: { id: w.userId }, data: { name } });
  revalidatePath('/dashboard', 'layout');
  return { ok: 'Name saved.' };
}

export async function changeEmail(_: FormResult, form: FormData): Promise<FormResult> {
  const w = await getWorkspace();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'That email address doesn’t look right.' };
  const user = await db.user.findUnique({ where: { id: w.userId } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return { error: 'Your current password is incorrect.' };
  if (email === user.email) return { ok: 'That is already your email.' };
  if (await db.user.findUnique({ where: { email } })) return { error: 'Another login already uses that email.' };
  await db.user.update({ where: { id: user.id }, data: { email, emailVerifiedAt: null } });
  await logActivity(w.accountId, email, 'email_changed', {});
  const sent = await sendVerificationEmail(user.id).catch(() => false);
  return { ok: `Email changed. Use it the next time you sign in.${sent ? ' We sent a link to confirm it.' : ''}` };
}

export async function changePassword(_: FormResult, form: FormData): Promise<FormResult> {
  const w = await getWorkspace();
  const current = String(form.get('current') ?? '');
  const next = String(form.get('next') ?? '');
  const confirm = String(form.get('confirm') ?? '');
  if (next.length < 8) return { error: 'Use at least 8 characters for the new password.' };
  if (next !== confirm) return { error: 'The new passwords don’t match.' };
  const user = await db.user.findUnique({ where: { id: w.userId } });
  if (!user || !(await bcrypt.compare(current, user.passwordHash))) return { error: 'Your current password is incorrect.' };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(next, 12) } });
  await logActivity(w.accountId, w.email, 'password_changed', {});
  return { ok: 'Password changed. Any reset links sent earlier no longer work.' };
}

/* ---------- workspace ---------- */

export async function renameWorkspace(_: FormResult, form: FormData): Promise<FormResult> {
  const w = await getWorkspace();
  if (!w.can('ADMIN')) return { error: 'Only an owner or admin can rename the workspace.' };
  const name = String(form.get('name') ?? '').trim().slice(0, 80);
  if (!name) return { error: 'Add a workspace name.' };
  await db.account.update({ where: { id: w.accountId }, data: { name } });
  await logActivity(w.accountId, w.email, 'workspace_renamed', { name });
  revalidatePath('/dashboard', 'layout');
  return { ok: 'Workspace renamed.' };
}

/* ---------- team ---------- */

export async function createInvite(_: FormResult, form: FormData): Promise<FormResult> {
  const w = await getWorkspace();
  if (!w.can('ADMIN')) return { error: 'Only an owner or admin can invite people.' };
  const role = String(form.get('role') ?? 'AGENT_MANAGER');
  if (!isRole(role)) return { error: 'Pick a role.' };
  if (role === 'OWNER' && w.role !== 'OWNER') return { error: 'Only an owner can invite another owner.' };
  const link = `${appUrl()}/invite/${createInviteToken(w.accountId, role, w.email ?? '')}`;
  await logActivity(w.accountId, w.email, 'invite_created', { role: role.toLowerCase() });
  return { ok: `Anyone with this link can join as ${roleLabel(role)} for the next ${INVITE_TTL_DAYS} days.`, link };
}

async function memberInWorkspace(accountId: string, memberId: string) {
  return db.accountUser.findFirst({ where: { id: memberId, accountId }, include: { user: true } });
}

async function ownerCount(accountId: string) {
  return db.accountUser.count({ where: { accountId, role: 'OWNER' } });
}

export async function changeRole(_: FormResult, form: FormData): Promise<FormResult> {
  const w = await getWorkspace();
  if (!w.can('ADMIN')) return { error: 'Only an owner or admin can change roles.' };
  const role = String(form.get('role') ?? '');
  if (!isRole(role)) return { error: 'Pick a role.' };
  const member = await memberInWorkspace(w.accountId, String(form.get('memberId')));
  if (!member) return { error: 'That person is no longer in this workspace.' };
  if (member.userId === w.userId) return { error: 'You can’t change your own role.' };
  if ((role === 'OWNER' || member.role === 'OWNER') && w.role !== 'OWNER') return { error: 'Only an owner can change owner access.' };
  if (member.role === 'OWNER' && role !== 'OWNER' && (await ownerCount(w.accountId)) <= 1) return { error: 'A workspace needs at least one owner.' };
  await db.accountUser.update({ where: { id: member.id }, data: { role } });
  await logActivity(w.accountId, w.email, 'role_changed', { member: member.user.email, role: role.toLowerCase() });
  revalidatePath('/dashboard/account');
  return { ok: `${member.user.name ?? member.user.email} is now ${roleLabel(role)}.` };
}

export async function removeMember(_: FormResult, form: FormData): Promise<FormResult> {
  const w = await getWorkspace();
  if (!w.can('ADMIN')) return { error: 'Only an owner or admin can remove people.' };
  const member = await memberInWorkspace(w.accountId, String(form.get('memberId')));
  if (!member) return { error: 'That person is no longer in this workspace.' };
  if (member.userId === w.userId) return { error: 'Use “Leave workspace” to remove yourself.' };
  if (member.role === 'OWNER' && w.role !== 'OWNER') return { error: 'Only an owner can remove an owner.' };
  if (member.role === 'OWNER' && (await ownerCount(w.accountId)) <= 1) return { error: 'A workspace needs at least one owner.' };
  await db.accountUser.delete({ where: { id: member.id } });
  await logActivity(w.accountId, w.email, 'member_removed', { member: member.user.email });
  revalidatePath('/dashboard/account');
  return { ok: `${member.user.name ?? member.user.email} was removed. Their access ends now.` };
}

export async function createResetLink(_: FormResult, form: FormData): Promise<FormResult> {
  const w = await getWorkspace();
  if (!w.can('ADMIN')) return { error: 'Only an owner or admin can create reset links.' };
  const member = await memberInWorkspace(w.accountId, String(form.get('memberId')));
  if (!member) return { error: 'That person is no longer in this workspace.' };
  if (!hasRole(w.role, member.role)) return { error: 'You can only reset passwords for people at or below your role.' };
  await logActivity(w.accountId, w.email, 'reset_link_created', { member: member.user.email });
  return {
    ok: `Send this to ${member.user.name ?? member.user.email}. It works once and expires in ${RESET_TTL_HOURS} hours.`,
    link: `${appUrl()}/reset/${createResetToken(member.userId, member.user.passwordHash)}`,
  };
}

/* ---------- leaving and deleting ---------- */

export async function leaveWorkspace(_: FormResult): Promise<FormResult> {
  const w = await getWorkspace();
  const me = await db.accountUser.findUnique({ where: { accountId_userId: { accountId: w.accountId, userId: w.userId } } });
  if (!me) return { error: 'You are no longer in this workspace.' };
  if (me.role === 'OWNER' && (await ownerCount(w.accountId)) <= 1) return { error: 'You are the only owner. Make someone else an owner first, or delete the workspace.' };
  await db.accountUser.delete({ where: { id: me.id } });
  await logActivity(w.accountId, w.email, 'member_left', {});
  return { ok: 'left' };
}

export async function deleteWorkspace(_: FormResult, form: FormData): Promise<FormResult> {
  const w = await getWorkspace();
  if (w.role !== 'OWNER') return { error: 'Only an owner can delete the workspace.' };
  if (String(form.get('confirm') ?? '').trim() !== w.accountName) return { error: 'Type the workspace name exactly to confirm.' };
  // Everything in the workspace goes with it (the schema cascades from Account).
  await db.account.delete({ where: { id: w.accountId } });
  // A login that now belongs to no workspace is removed too: nothing of theirs remains.
  const stillMember = await db.accountUser.count({ where: { userId: w.userId } });
  if (!stillMember) await db.user.delete({ where: { id: w.userId } });
  return { ok: stillMember ? 'deleted' : 'deleted-user' };
}

const roleLabel = (role: AccountRole) => ({ OWNER: 'an owner', ADMIN: 'an admin', AGENT_MANAGER: 'an agent manager', VIEWER: 'a viewer' })[role];
