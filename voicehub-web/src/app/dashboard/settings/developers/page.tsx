import Link from 'next/link';
import { ArrowUpRight } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { WEBHOOK_EVENTS } from '@/lib/webhooks';
import { KeyForm, WebhookForm, CopyValue } from './DeveloperForms';
import { revokeKey, toggleWebhook, deleteWebhook, sendTest, retryDelivery } from './actions';

export const dynamic = 'force-dynamic';

const when = (d: Date | null) => (d ? d.toLocaleString('en-ZA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'never');
const STATUS = { PENDING: 'Retrying', DELIVERED: 'Delivered', FAILED: 'Failed' } as Record<string, string>;

/** API keys for the public API, and webhooks that push events to the workspace's own systems. */
export default async function DevelopersPage() {
  const ws = await getWorkspace();
  const isAdmin = ws.can('ADMIN');
  const [keys, hooks] = await Promise.all([
    db.apiKey.findMany({ where: { accountId: ws.accountId, revokedAt: null }, orderBy: { createdAt: 'desc' } }),
    db.tenantWebhook.findMany({
      where: { accountId: ws.accountId },
      orderBy: { createdAt: 'asc' },
      include: { deliveries: { orderBy: { createdAt: 'desc' }, take: 8 } },
    }),
  ]);

  return (
    <div className="max-w-4xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Developers</h1>
        <p className="page-lead">
          Connect VoiceHub to your own systems: read conversations, calls, tickets and leads with an API key, and get told the moment something happens with a webhook.{' '}
          <Link href="/docs/api" className="inline-flex items-center gap-0.5 underline underline-offset-4">API reference<ArrowUpRight size={13} /></Link>
        </p>
      </div>

      {!isAdmin && <p role="status" className="vh-plan-notice mb-5">Only an owner or admin can create keys or webhooks. You can see what’s set up.</p>}

      <section data-rise className="panel mb-6 overflow-hidden" aria-labelledby="keys-title">
        <div className="p-5 pb-4">
          <h2 id="keys-title" className="panel-title">API keys</h2>
          <p className="mt-0.5 text-sm text-ink-muted">Send a key as <code>Authorization: Bearer vh_live_…</code>. Each key can read and create for this workspace only, 120 requests a minute.</p>
        </div>
        {isAdmin && <KeyForm />}
        <ul className="divide-y divide-line border-t border-line">
          {keys.map((k) => (
            <li key={k.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{k.name}</p>
                <p className="text-xs text-ink-muted"><code>{k.prefix}…</code> · created {when(k.createdAt)}{k.createdBy ? ` by ${k.createdBy}` : ''} · last used {when(k.lastUsedAt)}</p>
              </div>
              {isAdmin && (
                <form action={revokeKey}>
                  <input type="hidden" name="id" value={k.id} />
                  <button type="submit" className="btn-ghost">Revoke</button>
                </form>
              )}
            </li>
          ))}
          {!keys.length && <li className="px-5 py-5 text-sm text-ink-muted">No active keys.</li>}
        </ul>
      </section>

      <section data-rise className="panel overflow-hidden" aria-labelledby="hooks-title">
        <div className="p-5 pb-4">
          <h2 id="hooks-title" className="panel-title">Webhooks</h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            We POST JSON to your address and sign it: check <code>X-VoiceHub-Signature</code>, the HMAC-SHA256 of the raw body with the webhook’s secret. Failed deliveries are retried for about five hours.
          </p>
        </div>
        {isAdmin && <WebhookForm events={WEBHOOK_EVENTS.map((e) => ({ value: e.value, label: e.label }))} />}
        <ul className="divide-y divide-line border-t border-line">
          {hooks.map((h) => (
            <li key={h.id} className="vh-hook px-5 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-all text-sm font-medium">{h.url}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{h.active ? 'On' : 'Paused'} · {h.events.join(', ')}</p>
                </div>
                {isAdmin && (
                  <div className="flex flex-wrap gap-2">
                    <form action={sendTest}><input type="hidden" name="id" value={h.id} /><button type="submit" className="btn-ghost">Send test</button></form>
                    <form action={toggleWebhook}><input type="hidden" name="id" value={h.id} /><button type="submit" className="btn-ghost">{h.active ? 'Pause' : 'Turn on'}</button></form>
                    <form action={deleteWebhook}><input type="hidden" name="id" value={h.id} /><button type="submit" className="btn-ghost">Delete</button></form>
                  </div>
                )}
              </div>
              {isAdmin && (
                <details className="vh-hook-secret mt-3">
                  <summary className="cursor-pointer text-xs text-ink-muted">Show signing secret</summary>
                  <div className="mt-2"><CopyValue value={h.secret} label="signing secret" /></div>
                </details>
              )}
              {h.deliveries.length > 0 && (
                <table className="data-table vh-deliveries mt-3">
                  <thead><tr><th>Event</th><th>When</th><th>Result</th><th><span className="sr-only">Retry</span></th></tr></thead>
                  <tbody>
                    {h.deliveries.map((d) => (
                      <tr key={d.id}>
                        <td><code className="text-xs">{d.event}</code></td>
                        <td className="text-xs">{when(d.createdAt)}</td>
                        <td className="text-xs" data-status={d.status}>{STATUS[d.status] ?? d.status}{d.status === 'DELIVERED' ? (d.responseCode ? ` · ${d.responseCode}` : '') : d.error ? ` · ${d.error.slice(0, 60)}` : ''}</td>
                        <td className="text-right">
                          {isAdmin && d.status === 'FAILED' && (
                            <form action={retryDelivery}><input type="hidden" name="id" value={d.id} /><button type="submit" className="text-xs underline underline-offset-4">Retry</button></form>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </li>
          ))}
          {!hooks.length && <li className="px-5 py-5 text-sm text-ink-muted">No webhooks yet.</li>}
        </ul>
      </section>
    </div>
  );
}
