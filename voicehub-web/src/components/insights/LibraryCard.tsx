import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Icon } from '@phosphor-icons/react';
import { ArrowUpRight } from '@phosphor-icons/react/dist/ssr';

/**
 * A library card (a knowledge base, an agent, a number) in the board card's
 * frame: its icon and name up top, a short description, then a pill and any
 * round actions along the foot. The arrow sits in the notched corner.
 */
export default function LibraryCard({ icon: CardIcon, title, kind, description, pill, actions, href, highlight }: {
  icon: Icon;
  title: string;
  kind?: string | null;
  description?: string | null;
  pill?: ReactNode;
  actions?: ReactNode;
  href?: string | null;
  highlight?: boolean;
}) {
  return (
    <article className="vh-bcard" data-highlight={highlight ? 'true' : undefined}>
      <div className="vh-bcard-body" data-notched={href ? 'true' : undefined}>
        <header className="vh-bcard-person">
          <span className="vh-bcard-avatar vh-bcard-avatar--icon"><CardIcon size={20} /></span>
          <div className="min-w-0">
            <strong>{title}</strong>
            {kind && <span>{kind}</span>}
          </div>
        </header>
        {description && <p className="vh-bcard-text">{description}</p>}
        {(pill || actions) && <footer className="vh-bcard-foot">
          {pill && <div className="vh-bcard-status">{pill}</div>}
          {actions}
        </footer>}
      </div>
      {href && <Link className="vh-bcard-go" href={href} aria-label={`Open ${title}`}><ArrowUpRight size={20} /></Link>}
    </article>
  );
}
