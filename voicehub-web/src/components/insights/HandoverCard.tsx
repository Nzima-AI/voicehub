import Link from 'next/link';
import { ArrowUpRight, ChatsCircle, Clock, EnvelopeSimple, Globe, PhoneCall, WhatsappLogo } from '@phosphor-icons/react/dist/ssr';

export interface WaitingCustomer { id: string; name: string; reason: string; channel: string; href: string; initials?: string }

const CHANNEL_ICON: Record<string, typeof ChatsCircle> = { WHATSAPP: WhatsappLogo, WEBCHAT: Globe, EMAIL: EnvelopeSimple, VOICE: PhoneCall };
const CHANNEL_NAME: Record<string, string> = { WHATSAPP: 'WhatsApp', WEBCHAT: 'Web chat', EMAIL: 'Email', VOICE: 'Call' };

/**
 * The handover queue as one glowing card: how many customers are waiting,
 * the longest wait, a stack of who's in line, and the next customer on a
 * frosted panel you can open straight away.
 */
export default function HandoverCard({ count, waiting, longestWait, inboxHref, extra }: {
  count: number;
  waiting: WaitingCustomer[];
  /** e.g. "23 min"; omitted when nobody is waiting */
  longestWait?: string | null;
  inboxHref: string;
  /** a second fact for the meta line, e.g. "2 urgent tickets" */
  extra?: string | null;
}) {
  const [next, ...rest] = waiting;
  const stack = waiting.slice(0, 4);
  return (
    <section data-rise data-tour="needs-you" className="vh-handover" aria-labelledby="handover-title">
      <div className="vh-handover-top">
        <h2 id="handover-title">Handover queue</h2>
        <Link href={inboxHref} className="vh-handover-open" aria-label="Open the handover inbox"><ArrowUpRight size={22} /></Link>
      </div>
      <p className="vh-handover-count"><strong>{count}</strong><span>{count === 1 ? 'waiting' : 'waiting'}</span></p>
      <p className="vh-handover-meta">
        <Clock size={16} weight="fill" />
        {count ? [longestWait && `Longest wait ${longestWait}`, extra].filter(Boolean).join(' · ') || 'Customers need a person' : extra ?? 'Nobody is waiting'}
      </p>

      <div className="vh-handover-stack" aria-hidden="true">
        {stack.length ? stack.map((c, i) => {
          const Icon = CHANNEL_ICON[c.channel] ?? ChatsCircle;
          return <span key={c.id} className={`vh-handover-face vh-handover-face--${i}`} style={{ animationDelay: `${i * -1.5}s` }}>{c.initials ?? <Icon size={i === 0 ? 34 : 22} />}</span>;
        }) : <span className="vh-handover-face vh-handover-face--calm"><ChatsCircle size={40} /></span>}
        {count > stack.length && <span className="vh-handover-more">+{count - stack.length}</span>}
      </div>

      {next ? (
        <Link href={next.href} className="vh-handover-next">
          <span className="min-w-0 flex-1">
            <span className="vh-handover-label">Next in line · {CHANNEL_NAME[next.channel] ?? 'Chat'}</span>
            <strong>{next.name}</strong>
            <span className="vh-handover-reason">{next.reason}</span>
          </span>
          <span className="vh-handover-go" aria-hidden="true"><ArrowUpRight size={16} /></span>
        </Link>
      ) : (
        <div className="vh-handover-next">
          <span className="min-w-0 flex-1">
            <strong>All caught up</strong>
            <span className="vh-handover-reason">When an agent hands a customer to your team, they wait here.</span>
          </span>
        </div>
      )}
      {rest.length > 0 && <span className="sr-only">Also waiting: {rest.map((r) => r.name).join(', ')}</span>}
    </section>
  );
}
