'use client';

export default function LeadStageSelect({
  leadId,
  currentStage,
  action,
}: {
  leadId: string;
  currentStage: string;
  action: (formData: FormData) => Promise<void>;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="leadId" value={leadId} />
      <select
        name="stage"
        defaultValue={currentStage}
        onChange={(e) => e.target.form?.requestSubmit()}
        className="border border-slate-300 rounded-md px-2 py-1 text-xs"
      >
        <option value="new">New</option>
        <option value="contacted">Contacted</option>
        <option value="qualified">Qualified</option>
        <option value="won">Won</option>
        <option value="lost">Lost</option>
      </select>
    </form>
  );
}
