'use client';

export default function TicketStatusSelect({
  ticketId,
  currentStatus,
  action,
}: {
  ticketId: string;
  currentStatus: string;
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="ticketId" value={ticketId} />
      <select
        name="status"
        defaultValue={currentStatus}
        onChange={(e) => e.target.form?.requestSubmit()}
        className="border border-slate-300 rounded-md px-2 py-1 text-xs"
      >
        <option value="OPEN">Open</option>
        <option value="IN_PROGRESS">In progress</option>
        <option value="RESOLVED">Resolved</option>
      </select>
    </form>
  );
}
