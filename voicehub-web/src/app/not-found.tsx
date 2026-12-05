import Link from 'next/link';
import StatusPage from '@/components/StatusPage';

export default function NotFound() {
  return (
    <StatusPage code="404" title="This page isn’t here"
      text="The link may be old or mistyped. Your workspace and its data are safe."
      action={<Link href="/dashboard" className="btn-accent">Open the dashboard</Link>} />
  );
}
