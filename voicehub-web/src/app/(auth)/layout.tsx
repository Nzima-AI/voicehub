import Link from 'next/link';
import { PhoneCall, WhatsappLogo, Globe, ArrowsLeftRight } from '@phosphor-icons/react/dist/ssr';
import { Logo } from '@/components/shell/Sidebar';

/** Sign in and sign up: the form on the left, a glimpse of the product on the right. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" className="flex items-center gap-2.5"><Logo /><span className="text-[17px] font-medium tracking-tight">VoiceHub</span></Link>
        <div className="flex flex-1 items-center">
          <div className="w-full max-w-sm">{children}</div>
        </div>
        <p className="text-xs text-ink-muted">© {new Date().getFullYear()} Nzima AI Solutions</p>
      </div>

      <aside className="relative hidden overflow-hidden bg-teal-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-96 w-96 rounded-full bg-orange-500/25 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-[30rem] rounded-full bg-teal-700/50 blur-3xl" />
        <div className="relative">
          <p className="text-[13px] text-orange-500">From R499 a month, 300 call minutes included</p>
          <h2 className="mt-3 max-w-md text-[40px] font-normal leading-[1.05] tracking-[-0.035em]">One agent for your calls, WhatsApp and web chat.</h2>
          <div className="mt-6 flex gap-3 text-white/70">
            <span className="chip border border-white/15 px-3 py-1"><PhoneCall size={14} />Calls</span>
            <span className="chip border border-white/15 px-3 py-1"><WhatsappLogo size={14} />WhatsApp</span>
            <span className="chip border border-white/15 px-3 py-1"><Globe size={14} />Web chat</span>
          </div>
        </div>

        <div className="relative max-w-md rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur">
          <div className="flex items-center justify-between text-xs text-white/50"><span>Call · Front desk agent</span><span className="font-mono">01:42</span></div>
          <p className="mt-3 text-[15px] text-white/70">“I was charged twice for order 2281.”</p>
          <p className="mt-2 text-[15px] text-white">I can see two payments of R1,240. I have raised a refund ticket and I am passing you to our accounts team.</p>
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-orange-500 px-3 py-2 text-sm font-medium text-teal-950">
            <ArrowsLeftRight size={16} />Handed to your team with a summary
          </div>
        </div>
      </aside>
    </div>
  );
}
