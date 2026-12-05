import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Terms of service', description: 'The terms for using VoiceHub.' };

const UPDATED = '5 December 2026';

export default function TermsPage() {
  return (
    <article className="vh-legal">
      <p className="vh-docs-kicker">Last updated {UPDATED}</p>
      <h1 className="vh-docs-title">Terms of service</h1>
      <div className="vh-prose">
        <p>These terms are an agreement between the business that signs up for VoiceHub (“you”) and Nzima AI Solutions (“we”). By creating a workspace you accept them on behalf of your business.</p>

        <h2>1. The service</h2>
        <p>VoiceHub lets you build AI agents that answer phone calls, WhatsApp messages and web chat, and hand customers to your team. Features depend on your plan and on the third-party services connected to your workspace.</p>

        <h2>2. Your account</h2>
        <p>Keep your login details private and give access only to people who work for you. You are responsible for what happens in your workspace, including what your team and your agents do.</p>

        <h2>3. Using it lawfully</h2>
        <ul>
          <li>You must have a lawful basis to contact every person your agents call or message, including consent where POPIA and the Electronic Communications and Transactions Act require it for direct marketing, and you must honour opt-outs.</li>
          <li>Tell callers they are speaking with an automated agent and, where the law requires, that calls are recorded or transcribed.</li>
          <li>Don’t use VoiceHub for anything illegal, deceptive, harassing or harmful, to impersonate anyone, or to try to break or overload the service.</li>
        </ul>

        <h2>4. AI answers</h2>
        <p>Agents answer from the instructions and knowledge you give them, using AI models that can make mistakes. Check your agents’ answers, keep your knowledge bases accurate, and make sure a person can take over when it matters. You are responsible for the commitments your agents make to your customers.</p>

        <h2>5. Plans and payment</h2>
        <ul>
          <li>New workspaces start on a free trial. Paid plans are monthly subscriptions in South African Rand, paid through PayFast, at the prices shown on the Billing page.</li>
          <li>Call minutes beyond your plan’s allowance are charged at the published per-minute rate.</li>
          <li>You may cancel at any time by emailing us; your plan runs to the end of the month you have paid for. We don’t refund partial months unless the law requires it.</li>
          <li>We may change prices with at least 30 days’ notice to workspace owners.</li>
        </ul>

        <h2>6. Your data</h2>
        <p>Your content and your customers’ conversations belong to you. You give us permission to process them only to run the service, as described in our <a href="/privacy">privacy policy</a>. You can delete your workspace and its data at any time.</p>

        <h2>7. Availability</h2>
        <p>We work to keep VoiceHub available and secure, but we don’t promise it will be uninterrupted or error-free, and it depends on third-party providers we don’t control. Service levels are available on Enterprise plans by agreement.</p>

        <h2>8. Suspension and ending</h2>
        <p>We may suspend a workspace that breaks these terms, puts others at risk, or isn’t paid, and will tell you why. You may stop using VoiceHub at any time.</p>

        <h2>9. Liability</h2>
        <p>To the extent the law allows, we are not liable for indirect or consequential loss, and our total liability in any twelve months is limited to the fees you paid us in that period. Nothing in these terms limits rights you have under the Consumer Protection Act where it applies.</p>

        <h2>10. General</h2>
        <p>South African law governs these terms. We may update them; if a change matters, we will tell workspace owners before it takes effect. Questions: <a href="mailto:hello@nzimasolutions.co.za">hello@nzimasolutions.co.za</a>.</p>
      </div>
    </article>
  );
}
