import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privacy policy', description: 'How VoiceHub handles personal information under POPIA.' };

const UPDATED = '5 December 2026';

// Who processes data for VoiceHub, what for, and where. Keep in step with the
// services the platform actually calls (see docs/architecture.md).
const PROCESSORS = [
  ['Supabase', 'Database hosting', 'European Union (Ireland)'],
  ['Vercel', 'Web application hosting', 'Global network'],
  ['Render', 'Voice runtime hosting', 'Region chosen at deployment'],
  ['Twilio', 'Phone numbers and call delivery', 'United States'],
  ['Deepgram', 'Speech to text for calls', 'United States'],
  ['Groq and OpenAI', 'Writing agent replies; OpenAI also indexes knowledge bases', 'United States'],
  ['Cartesia', 'Text to speech for calls', 'United States'],
  ['Meta (WhatsApp Cloud API)', 'WhatsApp message delivery', 'Global'],
  ['PayFast', 'Subscription payments', 'South Africa'],
  ['Apollo', 'Lead search, only for workspaces that add their own key', 'United States'],
  ['Resend', 'Account emails such as password resets, when switched on', 'United States'],
];

export default function PrivacyPage() {
  return (
    <article className="vh-legal">
      <p className="vh-docs-kicker">Last updated {UPDATED}</p>
      <h1 className="vh-docs-title">Privacy policy</h1>
      <div className="vh-prose">
        <p>VoiceHub is a service of Nzima AI Solutions (“we”). This policy explains what personal information we process, why, and the rights you have under the Protection of Personal Information Act, 2013 (POPIA).</p>

        <h2>Two roles</h2>
        <ul>
          <li><b>For people who use VoiceHub</b> (business owners and their staff), we are the <i>responsible party</i>: we decide how your account information is used.</li>
          <li><b>For your customers</b> (the people who call, message or chat with your agents), the business using VoiceHub is the responsible party and we are its <i>operator</i>: we process that information only on the business’s instructions, to provide the service.</li>
        </ul>

        <h2>What we process</h2>
        <ul>
          <li><b>Account information:</b> name, email address, a hashed password, your workspace name and role, and an activity log of changes made in the workspace.</li>
          <li><b>Billing information:</b> your plan and payment status. Card details are handled by PayFast; we never see or store them.</li>
          <li><b>Customer conversations:</b> call transcripts, call duration and cost, WhatsApp and web chat messages, phone numbers, and any tickets or leads your agents create.</li>
          <li><b>Your content:</b> agent prompts, knowledge bases, saved replies and tool settings.</li>
          <li><b>Technical information:</b> a session cookie to keep you signed in, and server logs used for security and fixing faults.</li>
        </ul>

        <h2>Why</h2>
        <p>To provide and secure the service, to bill for it, to support you, and to meet legal obligations. We do not sell personal information or use your customers’ conversations to advertise to anyone.</p>

        <h2>Who processes it for us</h2>
        <table className="vh-legal-table">
          <thead><tr><th>Provider</th><th>Purpose</th><th>Where</th></tr></thead>
          <tbody>{PROCESSORS.map(([who, what, where]) => <tr key={who}><td>{who}</td><td>{what}</td><td>{where}</td></tr>)}</tbody>
        </table>
        <p>Some of these providers are outside South Africa. Each processes data under its own data processing terms, and we rely on those terms to transfer personal information across borders as section 72 of POPIA allows. Ask us for the current list and terms at any time.</p>

        <h2>How long we keep it</h2>
        <p>We keep workspace data while the workspace exists. When an owner deletes a workspace, its agents, numbers, calls, conversations, tickets, leads and campaigns are deleted at once, and a login that no longer belongs to any workspace is deleted with it. Backups held by our database provider expire on their normal schedule. Billing records are kept for as long as tax law requires.</p>

        <h2>How we protect it</h2>
        <p>Data is encrypted in transit and at rest. Passwords are hashed, stored third-party keys are encrypted, every request is scoped to its own workspace, and messages between our systems are signed. Access to production systems is limited to the people who run the service.</p>

        <h2>Your rights</h2>
        <p>You may ask to see the personal information we hold about you, have it corrected or deleted, or object to how it is processed. If you are one of a business’s customers, contact that business first; we will help them respond. You may also complain to the Information Regulator (South Africa) at <a href="https://inforegulator.org.za">inforegulator.org.za</a>.</p>

        <h2>Contact</h2>
        <p>Our Information Officer can be reached at <a href="mailto:hello@nzimasolutions.co.za">hello@nzimasolutions.co.za</a>.</p>
        <p>If we change this policy in a way that matters, we will tell workspace owners by email or in the product before the change takes effect.</p>
      </div>
    </article>
  );
}
