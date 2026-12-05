'use client';

// Last resort when the root layout itself fails: plain markup, no app styles.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#061a1b', color: '#eef4f2', fontFamily: 'system-ui, sans-serif', textAlign: 'center', padding: 24 }}>
        <div>
          <p style={{ color: '#f2924a', letterSpacing: '.2em', fontSize: 13 }}>{error.digest ? `ERROR ${error.digest}` : 'ERROR'}</p>
          <h1 style={{ fontWeight: 400, fontSize: 40, margin: '12px 0' }}>VoiceHub hit a problem</h1>
          <p style={{ opacity: .65 }}>Please try again in a moment.</p>
          <button type="button" onClick={reset} style={{ marginTop: 24, padding: '12px 22px', borderRadius: 999, border: 0, background: '#f2924a', color: '#061a1b', fontSize: 15, cursor: 'pointer' }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
