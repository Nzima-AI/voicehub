'use client';

import { useFormState, useFormStatus } from 'react-dom';
import { eraseCustomer, type EraseResult } from './actions';

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn-ghost vh-danger-btn" disabled={pending}>{pending ? 'Deleting…' : 'Delete permanently'}</button>;
}

export default function EraseForm() {
  const [state, action] = useFormState<EraseResult, FormData>(eraseCustomer, {});
  return (
    <form action={action} className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Phone or WhatsApp number</span>
          <input name="contact" required inputMode="tel" placeholder="082 555 0199" className="w-full border px-3 py-2" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Type it again to confirm</span>
          <input name="confirm" required inputMode="tel" autoComplete="off" className="w-full border px-3 py-2" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Submit />
        {state.error && <p role="alert" className="text-sm text-orange-700">{state.error}</p>}
        {state.ok && <p role="status" className="text-sm text-teal-800">{state.ok}</p>}
      </div>
    </form>
  );
}
