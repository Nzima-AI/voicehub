import Link from 'next/link';
import { Logo } from '@/components/shell/Sidebar';
import PageMotion from '@/components/PageMotion';
import '../dashboard/workspace.css';

/** Docs and legal pages: the workspace's light system with a simple site header. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="vh-workspace vh-site min-h-screen">
      <header className="vh-site-head">
        <Link href="/" className="flex items-center gap-2.5"><span className="vh-brand-mark"><Logo /></span><span className="text-[19px] font-medium tracking-tight">VoiceHub</span></Link>
        <nav className="vh-site-nav" aria-label="Site">
          <Link href="/docs">Docs</Link>
          <Link href="/#pricing">Pricing</Link>
          <Link href="/signin">Sign in</Link>
          <Link href="/signup" className="btn-accent">Start free trial</Link>
        </nav>
      </header>
      <main className="vh-site-main"><PageMotion>{children}</PageMotion></main>
      <footer className="vh-site-foot">
        <span>© {new Date().getFullYear()} Nzima AI Solutions</span>
        <nav aria-label="Legal">
          <Link href="/docs">Docs</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <a href="mailto:hello@nzimasolutions.co.za">Contact</a>
        </nav>
      </footer>
    </div>
  );
}
