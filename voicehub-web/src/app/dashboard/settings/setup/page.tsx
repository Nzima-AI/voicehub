import { CheckCircle, CircleDashed, WarningCircle } from '@phosphor-icons/react/dist/ssr';
import { getWorkspace } from '@/lib/workspace';
import { integrationStatus } from '@/lib/integrations';
import { PAYFAST_IS_LIVE } from '@/lib/payfast';

export const dynamic = 'force-dynamic';

/** Pings the voice runtime's health route; a missing or sleeping runtime means calls can't be answered. */
async function runtimeReachable(): Promise<boolean | null> {
  const base = process.env.RUNTIME_PUBLIC_URL;
  if (!base) return null;
  try {
    const res = await fetch(`${base.replace(/\/$/, '')}/healthz`, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * What this deployment is connected to. Only whether each key is set is shown,
 * never a value, so any member can open it. Every feature still works without
 * its keys: it says so here and in place, and messages go to Needs a person.
 */
export default async function SetupPage() {
  await getWorkspace();
  const items = integrationStatus();
  const runtimeUp = await runtimeReachable();
  const connected = items.filter((i) => i.configured && (i.key !== 'runtime' || runtimeUp)).length;

  return (
    <div className="max-w-3xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Setup</h1>
        <p className="page-lead">
          {connected} of {items.length} services connected. Until a key is added, the feature it powers waits quietly and
          customers are passed to your team instead of seeing an error.
        </p>
      </div>

      <ul data-rise className="panel divide-y divide-line">
        {items.map((item) => {
          const unreachable = item.key === 'runtime' && item.configured && runtimeUp === false;
          const ok = item.configured && !unreachable;
          return (
            <li key={item.key} className="flex items-start gap-4 px-5 py-4">
              <span className="mt-0.5 shrink-0">
                {ok ? (
                  <CheckCircle size={18} weight="fill" className="text-orange-500" />
                ) : unreachable ? (
                  <WarningCircle size={18} className="text-ink-muted" />
                ) : (
                  <CircleDashed size={18} className="text-ink-muted" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 text-sm font-medium">
                  {item.label}
                  {item.key === 'payfast' && item.configured && (
                    <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-normal text-ink-muted">
                      {PAYFAST_IS_LIVE ? 'Live' : 'Sandbox'}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-sm text-ink-soft">{item.powers}</p>
                {!item.configured && (
                  <p className="mt-1.5 font-mono text-xs text-ink-muted">Needs {item.missing.join(', ')}</p>
                )}
                {unreachable && (
                  <p className="mt-1.5 text-xs text-ink-muted">The runtime address is set but it isn’t answering. Calls can’t be taken until it’s running.</p>
                )}
              </div>
              <span className={`shrink-0 text-xs ${ok ? 'text-ink' : 'text-ink-muted'}`}>
                {ok ? 'Connected' : unreachable ? 'Not reachable' : 'Waiting for keys'}
              </span>
            </li>
          );
        })}
      </ul>

      <p data-rise className="mt-4 text-xs text-ink-muted">
        Keys are added as environment variables on the hosting project, then the app is redeployed.
      </p>
    </div>
  );
}
