export function contactLabel(channel: string, externalContactId: string) {
  return channel === 'WHATSAPP' ? `+${externalContactId}` : `Visitor ${externalContactId.slice(-6)}`;
}

export function ConversationStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    HUMAN: 'bg-amber-100 text-amber-700',
    AI: 'bg-blue-100 text-blue-700',
    CLOSED: 'bg-slate-100 text-slate-500',
  };
  const labels: Record<string, string> = { HUMAN: 'Needs a person', AI: 'AI', CLOSED: 'Closed' };
  return <span className={`text-xs px-2 py-1 rounded-full ${styles[status] ?? ''}`}>{labels[status] ?? status}</span>;
}
