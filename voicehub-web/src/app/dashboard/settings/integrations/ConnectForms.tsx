'use client';

import { useFormState, useFormStatus } from 'react-dom';
import { connectShopify, connectWoo, type ConnectResult } from './actions';

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn-primary" disabled={pending}>{pending ? 'Checking…' : children}</button>;
}
const Message = ({ state }: { state: ConnectResult }) => (
  <>
    {state.error && <p role="alert" className="text-sm text-orange-700">{state.error}</p>}
    {state.ok && <p role="status" className="text-sm text-teal-800">{state.ok}</p>}
  </>
);
const Field = ({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <label className="block">
    <span className="mb-1.5 block text-sm font-medium">{label}</span>
    <input {...props} className="w-full border px-3 py-2" />
  </label>
);

export function ShopifyForm() {
  const [state, action] = useFormState(connectShopify, {});
  return (
    <form action={action} className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Shop address" name="shop" required placeholder="your-shop.myshopify.com" />
        <Field label="Admin API access token" name="token" type="password" required placeholder="shpat_…" autoComplete="off" />
      </div>
      <div className="flex flex-wrap items-center gap-3"><Submit>Connect Shopify</Submit><Message state={state} /></div>
    </form>
  );
}

export function WooForm() {
  const [state, action] = useFormState(connectWoo, {});
  return (
    <form action={action} className="grid gap-3">
      <Field label="Shop website" name="url" type="url" required placeholder="https://yourshop.co.za" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Consumer key" name="key" required placeholder="ck_…" autoComplete="off" />
        <Field label="Consumer secret" name="secret" type="password" required placeholder="cs_…" autoComplete="off" />
      </div>
      <div className="flex flex-wrap items-center gap-3"><Submit>Connect WooCommerce</Submit><Message state={state} /></div>
    </form>
  );
}
