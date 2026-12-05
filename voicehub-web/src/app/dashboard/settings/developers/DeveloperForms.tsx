'use client';

import { useEffect, useRef, useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { Check, Copy } from '@phosphor-icons/react';
import { createKey, saveWebhook, type HookState, type KeyState } from './actions';

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn-primary" disabled={pending}>{pending ? 'Working…' : children}</button>;
}

export function CopyValue({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="vh-secret">
      <code>{value}</code>
      <button type="button" className="vh-round" aria-label={`Copy ${label}`} onClick={() => navigator.clipboard.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); })}>
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </span>
  );
}

export function KeyForm() {
  const [state, action] = useFormState<KeyState, FormData>(createKey, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.key) form.current?.reset(); }, [state.key]);
  return (
    <div className="border-t border-line p-5">
      <form ref={form} action={action} className="flex flex-wrap items-end gap-3">
        <label className="block min-w-[220px] flex-1">
          <span className="mb-1.5 block text-sm font-medium">Key name</span>
          <input name="name" required maxLength={60} placeholder="Online shop" className="w-full border px-3 py-2" />
        </label>
        <Submit>Create key</Submit>
      </form>
      {state.error && <p role="alert" className="mt-3 text-sm text-orange-700">{state.error}</p>}
      {state.key && (
        <div role="status" className="vh-key-reveal mt-4">
          <p className="text-sm font-medium">Copy “{state.name}” now. It won’t be shown again.</p>
          <CopyValue value={state.key} label="API key" />
        </div>
      )}
    </div>
  );
}

export function WebhookForm({ events }: { events: { value: string; label: string }[] }) {
  const [state, action] = useFormState<HookState, FormData>(saveWebhook, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.saved) form.current?.reset(); }, [state]);
  return (
    <form ref={form} action={action} className="grid gap-4 border-t border-line p-5">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Endpoint address</span>
        <input name="url" type="url" required placeholder="https://example.com/voicehub-events" className="w-full border px-3 py-2" />
      </label>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Send these events</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {events.map((e) => (
            <label key={e.value} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="events" value={e.value} defaultChecked={e.value !== 'call.ended'} />
              <span>{e.label} <code className="text-xs text-ink-muted">{e.value}</code></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Submit>Add webhook</Submit>
        {state.error && <p role="alert" className="text-sm text-orange-700">{state.error}</p>}
      </div>
    </form>
  );
}
