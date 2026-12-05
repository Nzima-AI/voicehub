import Link from 'next/link';
import { Logo } from '@/components/shell/Sidebar';

/** The dark, on-brand page behind 404s and errors outside the dashboard. */
export default function StatusPage({ code, title, text, action }: { code: string; title: string; text: string; action?: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-teal-950 px-6 text-[#eef4f2]">
      <div className="w-full max-w-lg text-center">
        <Link href="/" className="mx-auto mb-10 flex w-fit items-center gap-2.5"><Logo /><span className="text-[17px] font-medium tracking-tight">VoiceHub</span></Link>
        <p className="font-mono text-sm tracking-[.2em] text-orange-500">{code}</p>
        <h1 className="mt-4 text-[44px] font-normal leading-[1.05] tracking-[-0.04em]">{title}</h1>
        <p className="mx-auto mt-4 max-w-md text-[15.5px] leading-relaxed text-white/60">{text}</p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          {action}
          <Link href="/" className="btn inline-flex bg-white/[0.07] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.14)] hover:bg-white/[0.12]">Home</Link>
        </div>
      </div>
    </main>
  );
}
