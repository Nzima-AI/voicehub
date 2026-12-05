'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { WarningCircle } from '@phosphor-icons/react';

/** Inside the dashboard the shell stays; only the page area shows the problem. */
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="vh-surface mx-auto mt-10 grid max-w-xl justify-items-center gap-3 p-10 text-center">
      <span className="vh-account-icon vh-account-icon--warn"><WarningCircle size={24} /></span>
      <h1 className="text-2xl font-normal">This page didn’t load</h1>
      <p className="text-sm text-ink-muted">Something went wrong on our side. Your data is safe. Try again, and if it keeps happening, email hello@nzimasolutions.co.za{error.digest ? ` with code ${error.digest}` : ''}.</p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={reset} className="btn-accent">Try again</button>
        <Link href="/dashboard" className="btn-ghost">Overview</Link>
      </div>
    </div>
  );
}
