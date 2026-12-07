'use client';

import { useState } from 'react';
import { CRM_OPTIONS, CRM_PROVIDERS, type CrmProvider } from '@/lib/crmOptions';

const LABELS: Record<string, string> = {
  url: 'Account or webhook URL',
  accessToken: 'Access token',
  clientId: 'Client ID',
  clientSecret: 'Client secret',
  tenantId: 'Microsoft Entra tenant ID',
  refreshToken: 'Refresh token',
  signingSecret: 'Webhook signing secret',
};
const SETUP: Record<CrmProvider, string> = {
  hubspot: 'Use a private app token with contact read access.',
  salesforce: 'Use your My Domain URL and a client credentials app with a run-as user who can read contacts.',
  dynamics: 'Use your Dataverse environment URL and a Microsoft Entra app with a Dataverse application user who can read contacts.',
  zoho: 'Use the Accounts URL for your region and an OAuth refresh token with Contacts READ and secure search access.',
  pipedrive: 'Use your company Pipedrive URL and a token for an account with access to the test contact.',
  webhook: 'Supply a public HTTPS endpoint that handles signed contact lookups and, optionally, case lookups.',
};

export default function CrmConnections({ initialConnected }: { initialConnected: CrmProvider[] }) {
  const [provider, setProvider] = useState<CrmProvider>('hubspot');
  const [connections, setConnections] = useState(initialConnected);
  const [email, setEmail] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const connected = connections.includes(provider);

  async function send(action: 'connect' | 'test' | 'disconnect', fields?: Record<string, FormDataEntryValue>) {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/integrations/crm', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, provider, email, reference, fields }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (action === 'disconnect') {
        setConnections((previous) => previous.filter((item) => item !== provider));
        setMessage('Connection removed.');
      } else {
        if (action === 'connect') setConnections((previous) => [...previous, provider]);
        if (data.result.found && data.result.status) setMessage(`Case status: ${data.result.status}`);
        else setMessage(data.result.found ? 'Connection verified. Matching record found.' : 'Connection verified. No matching record found.');
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not test the connection.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel mb-6 p-5" aria-labelledby="crm-title">
      <h2 id="crm-title" className="panel-title">CRM connections</h2>
      <p className="mt-2 mb-4 text-sm text-ink-muted">Connect a CRM and test a read-only lookup from this workspace.</p>
      <label className="block text-sm mb-3">
        Provider
        <select disabled={busy} className="block w-full border px-3 py-2 mt-1" value={provider}
          onChange={(event) => { setProvider(event.target.value as CrmProvider); setMessage(''); setReference(''); }}>
          {CRM_PROVIDERS.map((item) => (
            <option value={item} key={item}>{CRM_OPTIONS[item].label}{connections.includes(item) ? ' (connected)' : ''}</option>
          ))}
        </select>
      </label>
      <p className="text-sm text-ink-muted mb-3">{SETUP[provider]}</p>
      <form key={provider} className="grid gap-3" onSubmit={(event) => {
        event.preventDefault();
        void send(connected ? 'test' : 'connect', connected ? undefined : Object.fromEntries(new FormData(event.currentTarget)));
      }}>
        {!connected && CRM_OPTIONS[provider].fields.map((name) => (
          <label key={name} className="block text-sm">
            {LABELS[name]}
            <input name={name} required disabled={busy} autoComplete="off"
              type={/secret|token/i.test(name) ? 'password' : name === 'url' ? 'url' : 'text'}
              className="block w-full border px-3 py-2 mt-1" />
          </label>
        ))}
        <label className="block text-sm">
          Test contact email
          <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)}
            disabled={busy} className="block w-full border px-3 py-2 mt-1" />
        </label>
        {provider === 'webhook' && (
          <label className="block text-sm">
            Test case reference (optional)
            <input value={reference} onChange={(event) => setReference(event.target.value)}
              disabled={busy} maxLength={60} className="block w-full border px-3 py-2 mt-1" />
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" type="submit" disabled={busy}>{connected ? 'Test connection' : 'Connect and test'}</button>
          {connected && <button className="btn-ghost" type="button" disabled={busy} onClick={() => send('disconnect')}>Disconnect</button>}
        </div>
      </form>
      {message && <p role="status" className="mt-3 text-sm">{message}</p>}
    </section>
  );
}
