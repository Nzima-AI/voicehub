import Link from 'next/link';
import { MagnifyingGlass } from '@phosphor-icons/react/dist/ssr';

export default function DashboardNotFound() {
  return (
    <div className="vh-surface mx-auto mt-10 grid max-w-xl justify-items-center gap-3 p-10 text-center">
      <span className="vh-account-icon"><MagnifyingGlass size={22} /></span>
      <h1 className="text-2xl font-normal">Nothing here</h1>
      <p className="text-sm text-ink-muted">This record may have been deleted, or it belongs to another workspace.</p>
      <Link href="/dashboard" className="btn-ghost mt-3">Back to the overview</Link>
    </div>
  );
}
