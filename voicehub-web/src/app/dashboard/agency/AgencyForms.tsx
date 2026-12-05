'use client';

import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useFormState, useFormStatus } from 'react-dom';
import { useState } from 'react';
import { ArrowUpRight } from '@phosphor-icons/react';
import { createClient, type ClientResult } from './actions';

/** Switches the active workspace to a client and opens its overview. */
export function OpenClient({ accountId, label = 'Open' }: { accountId: string; label?: string }) {
  const { update } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn-ghost" disabled={busy} onClick={async () => {
      setBusy(true);
      await update({ activeAccountId: accountId });
      router.push('/dashboard');
      router.refresh();
    }}>{busy ? 'Opening…' : label}<ArrowUpRight size={14} /></button>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn-primary" disabled={pending}>{pending ? 'Creating…' : 'Add client'}</button>;
}

export function NewClientForm() {
  const [state, action] = useFormState<ClientResult, FormData>(createClient, {});
  return (
    <form action={action} className="grid gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block min-w-[220px] flex-1">
          <span className="mb-1.5 block text-sm font-medium">Client business name</span>
          <input key={state.accountId ?? 'new'} name="name" required maxLength={80} placeholder="Soweto Auto Spares" className="w-full border px-3 py-2" />
        </label>
        <Submit />
      </div>
      {state.error && <p role="alert" className="text-sm text-orange-700">{state.error}</p>}
      {state.ok && state.accountId && (
        <p role="status" className="flex flex-wrap items-center gap-3 text-sm text-teal-800">{state.ok} <OpenClient accountId={state.accountId} label="Set it up" /></p>
      )}
    </form>
  );
}
