import Link from 'next/link';
import type { Icon as IconComponent } from '@phosphor-icons/react';

/** A pill tab: icon and label, solid dark when it is the current view. */
export default function TabLink({ href, active, icon: Icon, count, children }: {
  href: string;
  active: boolean;
  icon?: IconComponent;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className="vh-tab" aria-current={active ? 'page' : undefined}>
      {Icon && <Icon size={18} weight={active ? 'fill' : 'regular'} />}
      {children}
      {count !== undefined && <span className="vh-tab-count">{count}</span>}
    </Link>
  );
}
