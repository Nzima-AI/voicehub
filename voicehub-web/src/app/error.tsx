'use client';

import { useEffect } from 'react';
import StatusPage from '@/components/StatusPage';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <StatusPage code={error.digest ? `ERROR ${error.digest}` : 'ERROR'} title="Something went wrong"
      text="We couldn’t load this page. Try again; if it keeps happening, email hello@nzimasolutions.co.za with the code above."
      action={<button type="button" onClick={reset} className="btn-accent">Try again</button>} />
  );
}
