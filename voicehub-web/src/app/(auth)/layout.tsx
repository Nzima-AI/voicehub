import { PhoneCall, WhatsappLogo, Globe } from '@phosphor-icons/react/dist/ssr';
import { Logo } from '@/components/shell/Sidebar';
import AuthShowcase from '@/components/AuthShowcase';
import AuthSwitch from '@/components/AuthSwitch';

/** Sign in and sign up: the form on the dark ground, the live call beside it. Same look as the landing page. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-dark relative isolate grid min-h-screen overflow-hidden bg-teal-950 text-[#eef4f2] lg:grid-cols-[1fr_1.1fr]">
      {/* the landing page's skyline, faint, and its grain */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <img src="/landing/assets/img/photo-f167206142.jpg" alt="" className="h-full w-full object-cover opacity-[0.16] saturate-[.7]" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#061a1b_0%,rgba(6,26,27,.85)_40%,rgba(6,26,27,.6)_100%),linear-gradient(180deg,rgba(6,26,27,.4),#061a1b)]" />
        <div className="auth-grain absolute inset-0" />
      </div>

      <div className="flex flex-col px-6 py-8 sm:px-12 lg:px-16">
        <div className="flex items-center justify-between gap-4">
          <a href="/" className="flex w-fit items-center gap-2.5"><Logo /><span className="text-[17px] font-medium tracking-tight">VoiceHub</span></a>
          <AuthSwitch />
        </div>
        <div className="relative flex flex-1 items-center py-12">
          <div aria-hidden className="pointer-events-none absolute left-[-10%] top-1/2 -z-10 h-[420px] w-[420px] -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(242,146,74,.10),transparent_75%)] blur-2xl" />
          <div className="w-full max-w-[420px]">{children}</div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-white/40">
          <span>© {new Date().getFullYear()} Nzima AI Solutions</span>
          <span>Need help? <a href="mailto:hello@nzimasolutions.co.za" className="text-white/60 underline decoration-white/20 underline-offset-4 hover:text-white">Email the team</a></span>
        </div>
      </div>

      <aside className="relative m-3 hidden overflow-hidden rounded-[28px] p-12 shadow-[inset_0_0_0_1px_rgba(255,255,255,.08)] lg:flex lg:flex-col">
        <div aria-hidden className="auth-flutes absolute inset-0 -z-10" />
        <div className="relative">
          <p className="inline-flex items-center gap-2.5 rounded-full bg-white/[0.05] px-3.5 py-1.5 text-[13px] text-white/80 shadow-[inset_0_0_0_1px_rgba(255,255,255,.1)]">
            <span className="auth-pulse relative h-2 w-2 rounded-full bg-orange-500" />From R499 a month, 300 call minutes included
          </p>
          <h2 className="mt-5 max-w-lg text-[44px] font-normal leading-[1.04] tracking-[-0.04em]">
            One agent for your calls, WhatsApp and <span className="bg-[linear-gradient(100deg,#f7b27a,#f2924a_45%,#e0703a)] bg-clip-text text-transparent">web chat</span>.
          </h2>
          <div className="mt-6 flex gap-2.5 text-[13px] text-white/75">
            {[[PhoneCall, 'Calls'], [WhatsappLogo, 'WhatsApp'], [Globe, 'Web chat']].map(([Icon, label]: any) => (
              <span key={label} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] px-3 py-1.5 shadow-[inset_0_0_0_1px_rgba(255,255,255,.1)]"><Icon size={14} className="text-orange-500" />{label}</span>
            ))}
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center py-14">
          <AuthShowcase />
        </div>
      </aside>
    </div>
  );
}
