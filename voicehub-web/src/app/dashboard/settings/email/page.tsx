import Link from 'next/link';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';
import { isConfigured } from '@/lib/integrations';
import { inboxAddress } from '@/lib/emailInbox';
import { CopyValue } from '../developers/DeveloperForms';
import { saveInbox, newAddress, turnOffInbox } from './actions';

export const dynamic = 'force-dynamic';

/** Customer emails arrive as conversations beside WhatsApp and web chat. */
export default async function EmailInboxPage() {
  const ws = await getWorkspace();
  const isAdmin = ws.can('ADMIN');
  const [account, agents] = await Promise.all([
    db.account.findUniqueOrThrow({ where: { id: ws.accountId }, select: { inboundEmailKey: true, emailAgentId: true, emailAutoReply: true } }),
    db.agent.findMany({ where: { accountId: ws.accountId, isSample: false }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);
  const ready = isConfigured('inbox');
  const on = Boolean(account.inboundEmailKey && account.emailAgentId);

  return (
    <div className="max-w-3xl">
      <div data-rise className="mb-6">
        <h1 className="page-title">Email inbox</h1>
        <p className="page-lead">Customer emails land in Conversations next to WhatsApp and web chat, and your team answers them in one place. Replies go out as normal emails in the same thread.</p>
      </div>

      {!ready && <p role="status" className="vh-plan-notice mb-5">Receiving email isn’t switched on for VoiceHub yet, so this inbox can be set up but won’t receive mail.</p>}
      {!isAdmin && <p role="status" className="vh-plan-notice mb-5">Only an owner or admin can change the inbox.</p>}

      {on && ready && (
        <section data-rise className="panel mb-6 grid gap-3 p-5" aria-labelledby="address-title">
          <h2 id="address-title" className="panel-title">Your inbox address</h2>
          <CopyValue value={inboxAddress(account.inboundEmailKey!)} label="inbox address" />
          <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-soft">
            <li>In your email provider, forward your support address (for example hello@yourbusiness.co.za) to this address.</li>
            <li>Send a test email from another account. It appears under <Link href="/dashboard/conversations" className="underline underline-offset-4">Conversations</Link>.</li>
          </ol>
          {isAdmin && (
            <div className="flex flex-wrap gap-2 pt-1">
              <form action={newAddress}><button type="submit" className="btn-ghost">New address</button></form>
              <form action={turnOffInbox}><button type="submit" className="btn-ghost">Turn off</button></form>
            </div>
          )}
        </section>
      )}

      <section data-rise className="panel p-5" aria-labelledby="inbox-settings">
        <h2 id="inbox-settings" className="panel-title">{on ? 'Settings' : 'Set up the inbox'}</h2>
        {agents.length ? (
          <form action={saveInbox} className="mt-4 grid gap-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Agent for email</span>
              <select name="agentId" defaultValue={account.emailAgentId ?? agents[0].id} disabled={!isAdmin} className="w-full border px-3 py-2 sm:w-80">
                {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <span className="mt-1 block text-xs text-ink-muted">Its knowledge base, keyword replies and handover rules apply to email too.</span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="autoReply" defaultChecked={account.emailAutoReply} disabled={!isAdmin} className="mt-1" />
              <span>Let the agent answer emails. <span className="text-ink-muted">Off: every email goes straight to Needs a person for your team.</span></span>
            </label>
            {isAdmin && <button type="submit" className="btn-primary w-fit">{on ? 'Save' : 'Create inbox address'}</button>}
          </form>
        ) : (
          <p className="mt-2 text-sm text-ink-muted">Create an agent first; email threads belong to an agent.</p>
        )}
      </section>
    </div>
  );
}
