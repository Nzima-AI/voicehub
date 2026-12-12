import { CalendarBlank, CheckCircle, ShoppingBag } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { isConfigured } from '@/lib/integrations';
import { DEFAULT_CALENDAR_CONFIG, type CalendarConfig } from '@/lib/googleCalendar';
import { disconnect, saveCalendarSettings } from './actions';
import { ShopifyForm, WooForm } from './ConnectForms';
import CrmConnections from './CrmConnections';
import { CRM_PROVIDERS } from '@/lib/crmOptions';

export const dynamic = 'force-dynamic';

const GOOGLE_NOTICE: Record<string, string> = {
  connected: 'Google Calendar is connected. Add the booking tools to an agent under its Tools.',
  denied: 'Google access wasn’t allowed, so nothing changed.',
  failed: 'Google Calendar couldn’t be connected. Try again.',
  not_allowed: 'Only an owner or admin can connect a calendar.',
  not_configured: 'Google sign-in isn’t switched on for VoiceHub yet.',
};
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The shop and calendar this workspace's agents can use. */
export default async function IntegrationsPage({ searchParams }: { searchParams: { google?: string } }) {
  const ws = await getWorkspace();
  const isAdmin = ws.can('ADMIN');
  const rows = await db.connection.findMany({ where: { accountId: ws.accountId } });
  const byKind = Object.fromEntries(rows.map((r) => [r.kind, r]));
  const store = byKind.shopify ?? byKind.woocommerce;
  const calendar = byKind.google_calendar;
  const cfg: CalendarConfig = { ...DEFAULT_CALENDAR_CONFIG, ...((calendar?.config as object) ?? {}) };
  const notice = searchParams.google ? GOOGLE_NOTICE[searchParams.google] : null;

  const Disconnect = ({ kind }: { kind: string }) => isAdmin ? (
    <form action={disconnect}><input type="hidden" name="kind" value={kind} /><button type="submit" className="btn-ghost">Disconnect</button></form>
  ) : null;

  return (
    <div className="max-w-3xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Integrations</h1>
        <p className="page-lead">Let your agents check orders in your shop and book appointments in your calendar, on calls, WhatsApp and web chat.</p>
      </div>
      {notice && <p role="status" className="vh-plan-notice mb-5">{notice}</p>}
      {!isAdmin && <p role="status" className="vh-plan-notice mb-5">Only an owner or admin can connect or disconnect.</p>}

      <section className="panel mb-6 space-y-4 p-5" aria-labelledby="channels-title">
        <h2 id="channels-title" className="panel-title">Customer channels</h2>
        <div>
          <h3 className="font-medium">Website</h3>
          <p className="text-sm text-ink-muted">Open an <a className="underline" href="/dashboard/agents">agent</a> and select Widget to install chat and try website voice.</p>
        </div>
        <div>
          <h3 className="font-medium">WhatsApp Business</h3>
          <p className="text-sm text-ink-muted">{isConfigured('whatsapp') ? 'Platform credentials are configured.' : 'Platform credentials are required.'} Assign the business number under <a className="underline" href="/dashboard/numbers">Phone numbers</a> and enable WhatsApp on the agent. Send a test message from a separate phone and verify a staff reply in <a className="underline" href="/dashboard/conversations">Conversations</a>.</p>
          {isAdmin && <p className="mt-1 text-sm text-ink-muted">Meta webhook callback path <code>/api/whatsapp/webhook</code></p>}
        </div>
        <div>
          <h3 className="font-medium">Existing phone system</h3>
          <p className="text-sm text-ink-muted">Add a number you already have under <a className="underline" href="/dashboard/numbers">Phone numbers</a> and choose the SIP carrier gateway. Your phone-system administrator can route missed or after-hours calls to it.</p>
        </div>
      </section>

      {isAdmin && <CrmConnections initialConnected={CRM_PROVIDERS.filter((provider) => byKind[`crm_${provider}`])} />}

      <section data-rise className="panel mb-6 p-5" aria-labelledby="shop-title">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="vh-bell-icon"><ShoppingBag size={18} /></span>
            <div>
              <h2 id="shop-title" className="panel-title">Online shop</h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                {store ? <><CheckCircle size={14} weight="fill" className="mr-1 inline text-teal-700" />{store.kind === 'shopify' ? 'Shopify' : 'WooCommerce'}: {store.label}</> : 'Shopify or WooCommerce. Customers get their order status; items and tracking only after they give the email or phone on the order.'}
              </p>
            </div>
          </div>
          {store && <Disconnect kind={store.kind} />}
        </div>
        {isAdmin && !store && (
          <div className="grid gap-6">
            <details className="vh-connect">
              <summary>Shopify</summary>
              <p className="my-3 text-sm text-ink-muted">In Shopify admin open <i>Settings → Apps and sales channels → Develop apps</i>, create an app with the <code>read_orders</code> and <code>read_fulfillments</code> scopes, install it, and copy the Admin API access token.</p>
              <ShopifyForm />
            </details>
            <details className="vh-connect">
              <summary>WooCommerce</summary>
              <p className="my-3 text-sm text-ink-muted">In WordPress open <i>WooCommerce → Settings → Advanced → REST API</i>, add a key with <b>Read</b> permission, and copy the consumer key and secret.</p>
              <WooForm />
            </details>
          </div>
        )}
      </section>

      <section data-rise className="panel p-5" aria-labelledby="cal-title">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="vh-bell-icon"><CalendarBlank size={18} /></span>
            <div>
              <h2 id="cal-title" className="panel-title">Google Calendar</h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                {calendar ? <><CheckCircle size={14} weight="fill" className="mr-1 inline text-teal-700" />{calendar.label}</> : 'Agents offer free times and book appointments straight into your calendar.'}
              </p>
            </div>
          </div>
          {calendar ? <Disconnect kind="google_calendar" /> : isAdmin && (
            isConfigured('google')
              ? <a href="/api/integrations/google/start" className="btn-primary">Connect Google Calendar</a>
              : <span className="text-xs text-ink-muted">Not available yet: VoiceHub’s Google sign-in isn’t set up.</span>
          )}
        </div>
        {calendar && (
          <form action={saveCalendarSettings} className="grid gap-4 border-t border-line pt-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium">Appointment length</span>
                <select name="minutes" defaultValue={cfg.minutes} disabled={!isAdmin} className="border px-3 py-2">
                  {[15, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}
                </select>
              </label>
              <label className="block"><span className="mb-1.5 block text-sm font-medium">From</span><input type="time" name="start" defaultValue={cfg.start} disabled={!isAdmin} className="border px-3 py-2" /></label>
              <label className="block"><span className="mb-1.5 block text-sm font-medium">Until</span><input type="time" name="end" defaultValue={cfg.end} disabled={!isAdmin} className="border px-3 py-2" /></label>
            </div>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Bookable days</legend>
              <div className="vh-days">
                {DAYS.map((d, i) => (
                  <label key={d} className="vh-day"><input type="checkbox" name="days" value={i + 1} defaultChecked={cfg.days.split(',').includes(String(i + 1))} disabled={!isAdmin} /><span>{d}</span></label>
                ))}
              </div>
            </fieldset>
            {isAdmin && <button type="submit" className="btn-ghost w-fit">Save booking hours</button>}
          </form>
        )}
      </section>
    </div>
  );
}
