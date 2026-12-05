'use client';

import { useRouter } from 'next/navigation';
import { useFormState, useFormStatus } from 'react-dom';
import { confirmTwoStep, newCodes, turnOffTwoStep, type TwoStepResult } from './actions';

function Submit({ children, tone = 'primary' }: { children: React.ReactNode; tone?: 'primary' | 'ghost' }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={tone === 'primary' ? 'btn-primary' : 'btn-ghost'} disabled={pending}>{pending ? 'Checking…' : children}</button>;
}

function Result({ state }: { state: TwoStepResult }) {
  return (
    <>
      {state.error && <p role="alert" className="text-sm text-orange-700">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-teal-800">{state.ok}</p>}
      {state.codes && (
        <div className="grid gap-2">
          <p className="text-sm font-medium">Save these recovery codes somewhere safe. Each works once if you lose your phone, and they won’t be shown again.</p>
          <ul className="vh-codes">{state.codes.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      )}
    </>
  );
}

const CodeInput = () => (
  <label className="block">
    <span className="mb-1.5 block text-sm font-medium">6-digit code from the app</span>
    <input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} className="w-40 border px-3 py-2 font-mono tracking-widest" />
  </label>
);

export function ConfirmForm() {
  const [state, action] = useFormState(confirmTwoStep, {});
  const router = useRouter();
  return (
    <form action={action} className="grid gap-3">
      {!state.codes && <div className="flex flex-wrap items-end gap-3"><CodeInput /><Submit>Turn on</Submit></div>}
      <Result state={state} />
      {state.codes && <button type="button" className="btn-primary w-fit" onClick={() => router.refresh()}>I’ve saved them</button>}
    </form>
  );
}

export function NewCodesForm() {
  const [state, action] = useFormState(newCodes, {});
  return (
    <form action={action} className="grid gap-3">
      <div className="flex flex-wrap items-end gap-3"><CodeInput /><Submit tone="ghost">New recovery codes</Submit></div>
      <Result state={state} />
    </form>
  );
}

export function TurnOffForm() {
  const [state, action] = useFormState(turnOffTwoStep, {});
  return (
    <form action={action} className="grid gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Your password</span>
          <input name="password" type="password" required autoComplete="current-password" className="w-56 border px-3 py-2" />
        </label>
        <Submit tone="ghost">Turn off</Submit>
      </div>
      <Result state={state} />
    </form>
  );
}
