'use client';

import { useEffect, useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { useSession, signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Key, Link as LinkIcon, SignOut, Trash, UserMinus } from '@phosphor-icons/react';
import type { FormResult } from './actions';
import { ROLE_OPTIONS } from '@/lib/roles';
import {
  changeEmail, changePassword, changeRole, createInvite, createResetLink, deleteWorkspace,
  leaveWorkspace, removeMember, renameWorkspace, updateProfile,
} from './actions';


function Submit({ children, tone = 'primary' }: { children: React.ReactNode; tone?: 'primary' | 'ghost' | 'danger' }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${tone === 'ghost' ? 'btn-ghost' : 'btn-primary'} ${tone === 'danger' ? 'vh-btn-danger' : ''} disabled:opacity-60`}>
      {pending ? 'Saving…' : children}
    </button>
  );
}

function Result({ state }: { state: FormResult }) {
  if (!state.ok && !state.error) return null;
  return <p role="status" className={`vh-form-note ${state.error ? 'is-error' : ''}`}>{state.error ?? state.ok}</p>;
}

function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="vh-copy-link">
      <LinkIcon size={16} />
      <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Link" />
      <button type="button" className="vh-round-sm" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); }} aria-label="Copy link">
        {copied ? <Check size={16} /> : <Copy size={16} />}
      </button>
    </div>
  );
}

export function ProfileForm({ name }: { name: string }) {
  const [state, action] = useFormState(updateProfile, {});
  return (
    <form action={action} className="vh-form">
      <label><span>Your name</span><input name="name" defaultValue={name} required maxLength={80} autoComplete="name" /></label>
      <div className="vh-form-row"><Submit>Save name</Submit><Result state={state} /></div>
    </form>
  );
}

export function EmailForm({ email }: { email: string }) {
  const [state, action] = useFormState(changeEmail, {});
  return (
    <form action={action} className="vh-form">
      <label><span>Sign-in email</span><input name="email" type="email" defaultValue={email} required autoComplete="email" /></label>
      <label><span>Current password</span><input name="password" type="password" required autoComplete="current-password" /></label>
      <div className="vh-form-row"><Submit>Change email</Submit><Result state={state} /></div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useFormState(changePassword, {});
  return (
    <form action={action} className="vh-form">
      <label><span>Current password</span><input name="current" type="password" required autoComplete="current-password" /></label>
      <div className="vh-form-pair">
        <label><span>New password</span><input name="next" type="password" required minLength={8} autoComplete="new-password" /></label>
        <label><span>Repeat new password</span><input name="confirm" type="password" required minLength={8} autoComplete="new-password" /></label>
      </div>
      <div className="vh-form-row"><Submit>Change password</Submit><Result state={state} /></div>
    </form>
  );
}

export function WorkspaceForm({ name, canEdit }: { name: string; canEdit: boolean }) {
  const [state, action] = useFormState(renameWorkspace, {});
  return (
    <form action={action} className="vh-form">
      <label><span>Workspace name</span><input name="name" defaultValue={name} required maxLength={80} disabled={!canEdit} /></label>
      {canEdit && <div className="vh-form-row"><Submit>Rename</Submit><Result state={state} /></div>}
    </form>
  );
}

export function InviteForm({ isOwner }: { isOwner: boolean }) {
  const [state, action] = useFormState(createInvite, {});
  return (
    <form action={action} className="vh-form">
      <div className="vh-form-pair vh-form-pair--action">
        <label><span>Invite someone as</span>
          <select name="role" defaultValue="AGENT_MANAGER">
            {ROLE_OPTIONS.filter((r) => isOwner || r.value !== 'OWNER').map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </label>
        <Submit>Create invite link</Submit>
      </div>
      <Result state={state} />
      {state.link && <CopyLink link={state.link} />}
    </form>
  );
}

export interface MemberView { id: string; name: string | null; email: string; role: string; isYou: boolean; joined: string }

export function MemberRow({ member, canManage, isOwner }: { member: MemberView; canManage: boolean; isOwner: boolean }) {
  const [roleState, roleAction] = useFormState(changeRole, {});
  const [removeState, removeAction] = useFormState(removeMember, {});
  const [resetState, resetAction] = useFormState(createResetLink, {});
  const editable = canManage && !member.isYou && (isOwner || member.role !== 'OWNER');
  const initials = (member.name ?? member.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  return (
    <li className="vh-member">
      <div className="vh-member-main">
        <span className="vh-member-avatar">{initials}</span>
        <div className="min-w-0 flex-1">
          <strong>{member.name ?? member.email}{member.isYou && <em>You</em>}</strong>
          <span>{member.email} · joined {member.joined}</span>
        </div>
        {editable ? (
          <form action={roleAction}>
            <input type="hidden" name="memberId" value={member.id} />
            <select name="role" defaultValue={member.role} aria-label={`Role for ${member.name ?? member.email}`} onChange={(e) => e.target.form?.requestSubmit()} className="vh-member-role">
              {ROLE_OPTIONS.filter((r) => isOwner || r.value !== 'OWNER').map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </form>
        ) : <span className="vh-member-role-static">{ROLE_OPTIONS.find((r) => r.value === member.role)?.label}</span>}
        {editable && <>
          <form action={resetAction}><input type="hidden" name="memberId" value={member.id} />
            <button type="submit" className="vh-round-sm" aria-label={`Create a password reset link for ${member.email}`} title="Password reset link"><Key size={16} /></button>
          </form>
          <form action={removeAction} onSubmit={(e) => { if (!confirm(`Remove ${member.name ?? member.email} from this workspace?`)) e.preventDefault(); }}>
            <input type="hidden" name="memberId" value={member.id} />
            <button type="submit" className="vh-round-sm vh-round-sm--danger" aria-label={`Remove ${member.email}`} title="Remove from workspace"><UserMinus size={16} /></button>
          </form>
        </>}
      </div>
      <Result state={roleState} /><Result state={removeState} /><Result state={resetState} />
      {resetState.link && <CopyLink link={resetState.link} />}
    </li>
  );
}

export function DangerZone({ workspaceName, isOwner }: { workspaceName: string; isOwner: boolean }) {
  const [leaveState, leaveAction] = useFormState(leaveWorkspace, {});
  const [deleteState, deleteAction] = useFormState(deleteWorkspace, {});
  const { update } = useSession();
  const router = useRouter();

  useEffect(() => {
    const done = leaveState.ok === 'left' || deleteState.ok === 'deleted';
    if (deleteState.ok === 'deleted-user') { signOut({ callbackUrl: '/?deleted=1' }); return; }
    if (done) update({ refresh: true }).then(() => { router.push('/dashboard'); router.refresh(); });
  }, [leaveState.ok, deleteState.ok, update, router]);

  return (
    <div className="vh-danger">
      <form action={leaveAction} className="vh-danger-row" onSubmit={(e) => { if (!confirm('Leave this workspace? You will need a new invite to come back.')) e.preventDefault(); }}>
        <div><strong>Leave workspace</strong><p>You lose access at once. Your login stays, for any other workspaces you belong to.</p></div>
        <Submit tone="ghost"><SignOut size={16} />Leave</Submit>
      </form>
      {leaveState.error && <p className="vh-form-note is-error">{leaveState.error}</p>}
      {isOwner && <form action={deleteAction} className="vh-danger-row vh-danger-row--delete">
        <div>
          <strong>Delete workspace</strong>
          <p>Permanently deletes its agents, numbers, calls, conversations, tickets, leads and campaigns. This can’t be undone. Type <b>{workspaceName}</b> to confirm.</p>
          <input name="confirm" placeholder={workspaceName} aria-label="Type the workspace name to confirm" autoComplete="off" />
        </div>
        <Submit tone="danger"><Trash size={16} />Delete</Submit>
      </form>}
      {deleteState.error && <p className="vh-form-note is-error">{deleteState.error}</p>}
    </div>
  );
}


export function SignOutButton() {
  return <button type="button" className="btn-ghost !bg-white" onClick={() => signOut({ callbackUrl: '/' })}><SignOut size={16} />Sign out</button>;
}
