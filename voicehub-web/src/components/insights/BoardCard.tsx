import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Icon } from '@phosphor-icons/react';
import { ArrowUpRight, ChatCircleText, Phone } from '@phosphor-icons/react/dist/ssr';

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '·';

/**
 * A board card: the person up top, the case in the middle beside its channel,
 * and its controls along the foot. A round arrow sits in a notch in the corner
 * when there is a record to open; `highlight` paints the card in the accent.
 */
export default function BoardCard({ person, detail, icon: ChannelIcon, title, meta, description, href, phone, status, highlight }: {
  person: string;
  detail?: string | null;
  icon: Icon;
  title: string;
  meta?: string | null;
  description?: string | null;
  href?: string | null;
  phone?: string | null;
  status?: ReactNode;
  highlight?: boolean;
}) {
  return (
    <article className="vh-bcard" data-highlight={highlight ? 'true' : undefined}>
      <div className="vh-bcard-body" data-notched={href ? 'true' : undefined}>
        <header className="vh-bcard-person">
          <span className="vh-bcard-avatar">{initials(person)}</span>
          <div className="min-w-0">
            <strong>{person}</strong>
            {detail && <span>{detail}</span>}
          </div>
        </header>

        <div className="vh-bcard-case">
          <span className="vh-bcard-icon"><ChannelIcon size={22} weight="regular" /></span>
          <div className="min-w-0">
            <h3>{title}</h3>
            {meta && <p className="vh-bcard-meta">{meta}</p>}
          </div>
        </div>
        {description && <p className="vh-bcard-text">{description}</p>}

        {(status || phone || href) && <footer className="vh-bcard-foot">
          {status && <div className="vh-bcard-status">{status}</div>}
          {phone && <a className="vh-bcard-round" href={`tel:${phone}`} aria-label={`Call ${person}`} title="Call"><Phone size={18} /></a>}
          {href && <Link className="vh-bcard-round vh-bcard-round--dark" href={href} aria-label={`Open the conversation with ${person}`} title="Open conversation"><ChatCircleText size={18} /></Link>}
        </footer>}
      </div>
      {href && <Link className="vh-bcard-go" href={href} aria-label={`Open ${title}`}><ArrowUpRight size={20} /></Link>}
    </article>
  );
}
