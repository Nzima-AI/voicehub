'use client';

import { useFormState, useFormStatus } from 'react-dom';
import { saveCustomPlan, type TermsResult } from './actions';

export interface Terms {
  name: string; ratePerMinute: number | null; monthlyFeeZar: number; minimumZar: number; includedMinutes: number;
  agents: number | null; numbers: number | null; whatsapp: boolean; campaigns: boolean; paymentDays: number; notes: string | null; startsAt: string;
}

function Submit({ existing }: { existing: boolean }) {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn-primary" disabled={pending}>{pending ? 'Saving…' : existing ? 'Save new terms' : 'Start custom plan'}</button>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

/** The negotiated terms for one workspace. */
export default function TermsForm({ accountId, terms, existing }: { accountId: string; terms: Terms; existing: boolean }) {
  const [state, action] = useFormState<TermsResult, FormData>(saveCustomPlan, {});
  const input = 'w-full border px-3 py-2 tabular-nums';
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="accountId" value={accountId} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Plan name" hint="What the customer sees on Billing">
          <input name="name" defaultValue={terms.name} maxLength={60} className="w-full border px-3 py-2" />
        </Field>
        <Field label="Rate per call minute (R)">
          <input name="rate" required inputMode="decimal" defaultValue={terms.ratePerMinute ?? ''} placeholder="0.85" className={input} />
        </Field>
        <Field label="Billing starts" hint="From the start of that month">
          <input name="starts" type="date" required defaultValue={terms.startsAt} className={input} />
        </Field>
        <Field label="Monthly fee (R)" hint="Blank or 0 for none">
          <input name="fee" inputMode="decimal" defaultValue={terms.monthlyFeeZar || ''} placeholder="0" className={input} />
        </Field>
        <Field label="Minutes in the fee" hint="Charged at the rate only after these">
          <input name="included" inputMode="numeric" defaultValue={terms.includedMinutes || ''} placeholder="0" className={input} />
        </Field>
        <Field label="Monthly minimum (R)" hint="The invoice is never less than this">
          <input name="minimum" inputMode="decimal" defaultValue={terms.minimumZar || ''} placeholder="0" className={input} />
        </Field>
        <Field label="Agents" hint="Blank for unlimited">
          <input name="agents" inputMode="numeric" defaultValue={terms.agents ?? ''} className={input} />
        </Field>
        <Field label="Phone numbers" hint="Blank for unlimited">
          <input name="numbers" inputMode="numeric" defaultValue={terms.numbers ?? ''} className={input} />
        </Field>
        <Field label="Payment terms (days)" hint="Invoice due this many days after issue">
          <input name="days" required inputMode="numeric" defaultValue={terms.paymentDays} className={input} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-5 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="whatsapp" defaultChecked={terms.whatsapp} />WhatsApp</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="campaigns" defaultChecked={terms.campaigns} />Outbound campaigns</label>
      </div>
      <Field label="Internal notes" hint="Only staff see this: who agreed what, and when">
        <textarea name="notes" rows={3} maxLength={2000} defaultValue={terms.notes ?? ''} className="w-full border px-3 py-2" />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Submit existing={existing} />
        {state.ok && <p role="status" className="text-sm text-ink-soft">{state.ok}</p>}
        {state.error && <p role="alert" className="text-sm text-orange-700">{state.error}</p>}
      </div>
    </form>
  );
}
