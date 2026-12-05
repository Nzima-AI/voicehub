'use client';

import { useFormState, useFormStatus } from 'react-dom';
import { requestCustomPlan, type RequestResult } from './actions';

function Submit({ again }: { again: boolean }) {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn-primary" disabled={pending}>{pending ? 'Sending…' : again ? 'Update request' : 'Ask for a custom plan'}</button>;
}

/** The request form on the Custom plan card: rough volume, seats and a note for our team. */
export default function CustomPlanRequest({ pending, disabled }: { pending: { monthlyMinutes: number | null; seats: number | null; message: string | null } | null; disabled?: boolean }) {
  const [state, action] = useFormState<RequestResult, FormData>(requestCustomPlan, {});
  return (
    <form action={action} className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Call minutes a month</span>
          <input name="minutes" type="number" min={1} inputMode="numeric" placeholder="50000" defaultValue={pending?.monthlyMinutes ?? undefined} disabled={disabled} className="w-full border px-3 py-2 tabular-nums" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Agents or seats</span>
          <input name="seats" type="number" min={1} inputMode="numeric" placeholder="40" defaultValue={pending?.seats ?? undefined} disabled={disabled} className="w-full border px-3 py-2 tabular-nums" />
        </label>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Anything we should know</span>
        <textarea name="message" rows={3} maxLength={1000} placeholder="Inbound support for three brands, busiest at month end." defaultValue={pending?.message ?? undefined} disabled={disabled} className="w-full border px-3 py-2" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Submit again={!!pending} />
        {state.ok && <p role="status" className="text-sm text-ink-soft">{state.ok}</p>}
        {state.error && <p role="alert" className="text-sm text-orange-700">{state.error}</p>}
      </div>
    </form>
  );
}
