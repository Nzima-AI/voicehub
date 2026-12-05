'use client';

import { useRef, useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { PhoneIncoming, PhoneOutgoing, UploadSimple } from '@phosphor-icons/react';
import { addLeads, createCampaign, updateCampaign, type CampaignResult } from './actions';

const WEEKDAYS = [
  { value: 1, label: 'Mon' }, { value: 2, label: 'Tue' }, { value: 3, label: 'Wed' }, { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' }, { value: 6, label: 'Sat' }, { value: 7, label: 'Sun' },
];
const VARIABLES = '{{first_name}}, {{name}}, {{company}}, {{title}}, or any column from your list';

export interface CampaignDefaults {
  id?: string;
  type: 'OUTBOUND' | 'INBOUND';
  name: string;
  agentId: string;
  numberId: string;
  script: string;
  firstMessage: string;
  voicemailMessage: string;
  outcomes: string[];
  concurrent: number;
  attempts: number;
  retryHours: number;
  days: number[];
  windowStart: string;
  windowEnd: string;
  startsAt: string;
  endsAt: string;
}

function Submit({ label, busy }: { label: string; busy: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn-primary" disabled={pending}>{pending ? busy : label}</button>;
}

function Field({ label, hint, children, wide }: { label: string; hint?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={`block ${wide ? 'col-span-full' : ''}`}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

/** A list pasted or loaded from a .csv file into one textarea. */
function LeadList({ name = 'leads' }: { name?: string }) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [count, setCount] = useState(0);
  const recount = (value: string) => setCount(value.split(/\r?\n/).filter((l) => /\d{9,}/.test(l.replace(/\D/g, ''))).length);
  return (
    <div className="grid gap-2">
      <textarea
        ref={area} name={name} rows={6} onChange={(e) => recount(e.target.value)}
        placeholder={'name,phone,company\nThandi Mokoena,082 123 4567,Rosebank Hardware\nPieter van Wyk,0731234567,'}
        className="w-full border px-3 py-2 font-mono text-sm"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        <span>{count ? `${count} line${count === 1 ? '' : 's'} with a phone number` : 'One lead per line, or a CSV with a header row. South African numbers in any format.'}</span>
        <label className="btn-ghost btn-sm cursor-pointer">
          <UploadSimple size={15} />Upload CSV
          <input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file || !area.current) return;
            area.current.value = (await file.text()).slice(0, 2_000_000);
            recount(area.current.value);
          }} />
        </label>
      </div>
    </div>
  );
}

export function AddLeadsForm({ campaignId }: { campaignId: string }) {
  const [state, action] = useFormState<CampaignResult, FormData>(addLeads, {});
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="campaignId" value={campaignId} />
      <LeadList />
      <div className="flex flex-wrap items-center gap-3">
        <Submit label="Add leads" busy="Adding…" />
        {state.ok && <p role="status" className="text-sm text-ink-soft">{state.ok}</p>}
        {state.error && <p role="alert" className="text-sm text-orange-700">{state.error}</p>}
      </div>
    </form>
  );
}

/** New campaign (with type, leads and consent) or editing an existing one's settings. */
export default function CampaignForm({ defaults, agents, numbers, outboundAllowed }: {
  defaults: CampaignDefaults;
  agents: { id: string; name: string }[];
  numbers: { id: string; label: string }[];
  outboundAllowed: boolean;
}) {
  const editing = !!defaults.id;
  const [state, action] = useFormState<CampaignResult, FormData>(editing ? updateCampaign : createCampaign, {});
  const [type, setType] = useState(defaults.type);
  const inbound = type === 'INBOUND';
  const input = 'w-full border px-3 py-2';

  return (
    <form action={action} className="grid gap-6">
      {editing ? <input type="hidden" name="campaignId" value={defaults.id} /> : <input type="hidden" name="type" value={type} />}

      {!editing && (
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Campaign type">
          {([
            { value: 'OUTBOUND', icon: PhoneOutgoing, title: 'Outbound', text: 'Your agent calls a list of people: follow-ups, promotions, reminders.' },
            { value: 'INBOUND', icon: PhoneIncoming, title: 'Inbound', text: 'A promotion’s number: calls to it get this script, and every result is counted.' },
          ] as const).map((option) => (
            <button
              key={option.value} type="button" role="radio" aria-checked={type === option.value}
              onClick={() => setType(option.value)}
              className={`vh-choice ${type === option.value ? 'is-on' : ''}`}
            >
              <option.icon size={22} />
              <span><strong>{option.title}</strong><span>{option.text}</span></span>
            </button>
          ))}
        </div>
      )}
      {!editing && !inbound && !outboundAllowed && (
        <p className="vh-plan-notice">Outbound campaigns are on the Business plan and custom plans. <a href="/dashboard/billing">See Billing</a>. Inbound campaigns work on every plan.</p>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="Campaign name" wide><input name="name" required maxLength={80} defaultValue={defaults.name} placeholder={inbound ? 'December radio ad' : 'Spring promotion follow-up'} className={input} /></Field>
        <Field label="Agent"><select name="agentId" defaultValue={defaults.agentId} className={input}>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <Field label={inbound ? 'Promotion number' : 'Call from'} hint={inbound ? 'Calls to this number get the campaign while it runs' : undefined}>
          <select name="numberId" defaultValue={defaults.numberId} className={input}>{numbers.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select>
        </Field>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="Greeting" hint={`Replaces the agent’s usual greeting. You can use ${VARIABLES}.`} wide>
          <input name="firstMessage" maxLength={500} defaultValue={defaults.firstMessage} placeholder={inbound ? 'Hi, thanks for calling about our December sale! How can I help?' : 'Hi {{first_name}}, it’s Lerato from Rosebank Hardware. Have you got a minute?'} className={input} />
        </Field>
        <Field label="Script and goal" hint="What the agent should know and aim for on these calls." wide>
          <textarea name="script" rows={4} maxLength={4000} defaultValue={defaults.script} placeholder={inbound ? 'Callers heard our radio ad: 20% off all paint until 31 December. Take their name and what they need, and book a visit if they want one.' : 'You’re following up on the spring promotion. Ask whether {{first_name}} would like a quote. If yes, take the quantity and book a call with sales.'} className={input} />
        </Field>
        <Field label="Outcomes" hint="After each call the AI picks one, so you can see what the campaign achieved. Comma-separated." wide>
          <input name="outcomes" defaultValue={defaults.outcomes.join(', ')} className={input} />
        </Field>
      </section>

      {inbound ? (
        <section className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" hint="Blank: as soon as you start it"><input name="startsAt" type="datetime-local" defaultValue={defaults.startsAt} className={input} /></Field>
          <Field label="Ends" hint="Then the number goes back to its usual agent"><input name="endsAt" type="datetime-local" defaultValue={defaults.endsAt} className={input} /></Field>
        </section>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-3">
            <span className="mb-1.5 block text-sm font-medium">Calling days</span>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((d) => (
                <label key={d.value} className="vh-day-chip"><input type="checkbox" name="days" value={d.value} defaultChecked={defaults.days.includes(d.value)} /><span>{d.label}</span></label>
              ))}
            </div>
          </div>
          <Field label="From" hint="South African time"><input name="windowStart" type="time" defaultValue={defaults.windowStart} className={input} /></Field>
          <Field label="Until"><input name="windowEnd" type="time" defaultValue={defaults.windowEnd} className={input} /></Field>
          <Field label="Calls at once"><input name="concurrent" type="number" min={1} max={20} defaultValue={defaults.concurrent} className={input} /></Field>
          <Field label="Attempts per lead" hint="When nobody answers"><input name="attempts" type="number" min={1} max={6} defaultValue={defaults.attempts} className={input} /></Field>
          <Field label="Hours between attempts"><input name="retryHours" type="number" min={1} max={72} defaultValue={defaults.retryHours} className={input} /></Field>
          <Field label="Voicemail message" hint={`Left after the beep when a machine answers; blank hangs up. You can use ${VARIABLES}.`} wide>
            <input name="voicemailMessage" maxLength={600} defaultValue={defaults.voicemailMessage} placeholder="Hi {{first_name}}, it’s Rosebank Hardware about our spring promotion. We’ll try you again, or call us on 011 000 0000." className={input} />
          </Field>
        </section>
      )}

      {!editing && !inbound && (
        <section className="grid gap-4">
          <div>
            <span className="mb-1.5 block text-sm font-medium">Who to call</span>
            <LeadList />
          </div>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" name="consent" className="mt-1" />
            <span>These people agreed to be contacted by us, and anyone who asks not to be called again will be removed. <span className="text-ink-muted">POPIA requires consent for direct marketing calls.</span></span>
          </label>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Submit label={editing ? 'Save changes' : 'Create campaign'} busy={editing ? 'Saving…' : 'Creating…'} />
        {state.ok && <p role="status" className="text-sm text-ink-soft">{state.ok}</p>}
        {state.error && <p role="alert" className="text-sm text-orange-700">{state.error}</p>}
      </div>
    </form>
  );
}
