import { WhatsappLogo, Globe, EnvelopeSimple } from '@phosphor-icons/react/dist/ssr';

export function contactLabel(channel: string, externalContactId: string) {
  return channel === 'WHATSAPP' ? `+${externalContactId}` : channel === 'EMAIL' ? externalContactId : `Visitor ${externalContactId.slice(-6)}`;
}

export const channelLabel = (channel: string) => (channel === 'WHATSAPP' ? 'WhatsApp' : channel === 'EMAIL' ? 'Email' : channel === 'VOICE' ? 'Voice' : 'Web chat');

export function ConversationStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    HUMAN: 'bg-orange-50 text-orange-600',
    AI: 'bg-teal-50 text-teal-900',
    CLOSED: 'bg-canvas text-ink-muted',
  };
  const labels: Record<string, string> = { HUMAN: 'Needs a person', AI: 'AI', CLOSED: 'Closed' };
  return <span className={`chip ${styles[status] ?? ''}`}>{labels[status] ?? status}</span>;
}

export function ChannelDot({ channel }: { channel: string }) {
  return channel === 'WHATSAPP' ? (
    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e7f8ee] text-[#128c4a]"><WhatsappLogo size={15} weight="fill" /></span>
  ) : channel === 'EMAIL' ? (
    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#fdeee2] text-[#a4511f]"><EnvelopeSimple size={15} /></span>
  ) : (
    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-900"><Globe size={15} /></span>
  );
}

export function timeAgo(d: Date) {
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
