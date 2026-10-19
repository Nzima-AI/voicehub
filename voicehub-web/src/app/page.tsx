import Link from 'next/link';
import { PRICING_TIERS } from '@/lib/pricing';

const FEATURES = [
  {
    title: 'Voice, WhatsApp & web chat — one agent brain',
    body: 'Build the agent once. It answers phone calls, replies on WhatsApp, and chats on your website — same personality, same knowledge, same tools.',
  },
  {
    title: 'No-code tools builder',
    body: 'Give your agent real abilities — save a lead, check an order, trigger your own webhook — without writing a line of code.',
  },
  {
    title: 'Built-in CRM',
    body: "Every call and chat becomes a lead automatically. No separate CRM subscription bolted on the side.",
  },
  {
    title: 'ZAR billing, POPIA-minded by default',
    body: 'PayFast checkout, Rand pricing, and a platform built around South African compliance expectations from day one.',
  },
  {
    title: 'Warm human handoff',
    body: 'Set trigger phrases and a SIP number — the agent hands off to a real person the moment a call needs one, with full context.',
  },
  {
    title: 'Sub-second voice responses',
    body: 'A streaming Twilio ⇄ Deepgram ⇄ LLM ⇄ Cartesia pipeline built for the same latency targets enterprise call centers expect.',
  },
];

const STEPS = [
  { step: '1', title: 'Sign up', body: 'Create your account and start on a free trial — no card required to try it.' },
  { step: '2', title: 'Build your agent', body: 'Write a system prompt, pick a voice, add tools, connect a phone number.' },
  { step: '3', title: 'Go live', body: 'Attach the number, enable WhatsApp or drop the widget on your site — you\'re answering calls.' },
];

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <header className="flex items-center justify-between mb-16">
        <span className="text-xl font-bold text-teal-900">VoiceHub</span>
        <nav className="flex items-center gap-6">
          <a href="#features" className="text-sm text-slate-600 hover:text-slate-900 hidden sm:inline">Features</a>
          <a href="#pricing" className="text-sm text-slate-600 hover:text-slate-900 hidden sm:inline">Pricing</a>
          <Link href="/signin" className="text-sm text-slate-600 hover:text-slate-900">Sign in</Link>
          <Link href="/signup" className="text-sm bg-orange-500 text-white px-4 py-2 rounded-md">Get started</Link>
        </nav>
      </header>

      <section className="mb-20">
        <h1 className="text-4xl font-bold text-teal-900 max-w-2xl mb-4">
          Build your own AI call center agent — no code required.
        </h1>
        <p className="text-lg text-slate-600 max-w-xl mb-8">
          Voice, WhatsApp, and web chat in one agent. ZAR billing, POPIA-compliant by default,
          built-in CRM. Sign up and launch your first agent in minutes.
        </p>
        <div className="flex gap-3">
          <Link href="/signup" className="inline-block bg-teal-900 text-white px-6 py-3 rounded-md font-medium">
            Start free
          </Link>
          <a href="#how-it-works" className="inline-block border border-slate-300 text-slate-700 px-6 py-3 rounded-md font-medium">
            See how it works
          </a>
        </div>
      </section>

      <section id="how-it-works" className="mb-20">
        <h2 className="text-2xl font-bold text-teal-900 mb-8">How it works</h2>
        <div className="grid gap-6 md:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.step}>
              <div className="w-8 h-8 rounded-full bg-orange-500 text-white flex items-center justify-center text-sm font-bold mb-3">
                {s.step}
              </div>
              <h3 className="font-semibold text-teal-900 mb-1">{s.title}</h3>
              <p className="text-sm text-slate-500">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="features" className="mb-20">
        <h2 className="text-2xl font-bold text-teal-900 mb-8">Everything you need to run support on autopilot</h2>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="border border-slate-200 rounded-lg p-5 bg-white">
              <h3 className="font-semibold text-teal-900 mb-2">{f.title}</h3>
              <p className="text-sm text-slate-500">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="mb-20">
        <h2 className="text-2xl font-bold text-teal-900 mb-8">Pricing</h2>
        <div className="grid gap-6 md:grid-cols-3 lg:grid-cols-5">
          {PRICING_TIERS.map((tier) => (
            <div key={tier.tier} className="rounded-lg border border-slate-200 p-5 bg-white flex flex-col">
              <h3 className="font-semibold text-teal-900">{tier.label}</h3>
              <p className="text-2xl font-bold my-2">
                {tier.priceZarPerMonth !== null ? `R${tier.priceZarPerMonth}/mo` : 'Custom'}
              </p>
              {tier.includedMinutes !== null && (
                <p className="text-sm text-slate-500 mb-3">{tier.includedMinutes} min/mo included</p>
              )}
              <ul className="text-sm text-slate-600 space-y-1 mb-4 flex-1">
                {tier.features.map((f) => <li key={f}>• {f}</li>)}
              </ul>
              <Link href="/signup" className="text-sm text-center bg-slate-100 hover:bg-slate-200 rounded-md py-2">
                Choose {tier.label}
              </Link>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-200 pt-8 text-sm text-slate-400 flex justify-between">
        <span>VoiceHub by Nzima AI Solutions</span>
        <a href="mailto:hello@nzimasolutions.co.za" className="hover:text-slate-600">hello@nzimasolutions.co.za</a>
      </footer>
    </main>
  );
}
