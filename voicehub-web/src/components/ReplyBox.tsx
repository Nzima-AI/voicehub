'use client';

import { useRef } from 'react';
import { PaperPlaneRight, Quotes } from '@phosphor-icons/react';

/** The staff reply box: a saved reply drops its text in to edit before sending. */
export default function ReplyBox({
  action,
  savedReplies,
  placeholder,
}: {
  action: (formData: FormData) => Promise<void>;
  savedReplies: { id: string; title: string; body: string }[];
  placeholder: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <form action={action} className="panel p-3">
      <textarea ref={ref} name="text" required rows={3} placeholder={placeholder} aria-label="Reply" className="w-full resize-y border-0 px-2 py-1.5 text-[15px] focus:ring-0" />
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-1 pt-3">
        {savedReplies.length > 0 && (
          <label className="flex items-center gap-2 text-sm text-ink-muted">
            <Quotes size={16} />
            <select
              aria-label="Insert a saved reply"
              defaultValue=""
              onChange={(e) => {
                const r = savedReplies.find((s) => s.id === e.target.value);
                if (r && ref.current) { ref.current.value = r.body; ref.current.focus(); }
                e.target.value = '';
              }}
              className="h-8 border px-2 py-0 text-sm"
            >
              <option value="" disabled>Saved replies</option>
              {savedReplies.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
            </select>
          </label>
        )}
        <button type="submit" className="btn-primary btn-sm ml-auto"><PaperPlaneRight size={14} />Send reply</button>
      </div>
    </form>
  );
}
