'use client';

import { useState } from 'react';
import type { WhatsappTemplate } from '@/lib/whatsapp';

/** Picks an approved template, fills its blanks, and shows the message as the customer will see it. */
export default function TemplateSender({ templates, action }: { templates: WhatsappTemplate[]; action: (form: FormData) => void }) {
  const [index, setIndex] = useState(0);
  const [values, setValues] = useState<string[]>([]);
  const t = templates[index];
  const preview = t.body.replace(/\{\{(\d+)\}\}/g, (_, n) => values[Number(n) - 1] || `[${n}]`);
  return (
    <form action={action} className="grid gap-3">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Template</span>
        <select name="template" value={index} onChange={(e) => { setIndex(Number(e.target.value)); setValues([]); }} className="w-full border px-3 py-2">
          {templates.map((tpl, i) => <option key={`${tpl.name}-${tpl.language}`} value={i}>{tpl.name.replace(/_/g, ' ')} ({tpl.language})</option>)}
        </select>
      </label>
      <input type="hidden" name="name" value={t.name} />
      <input type="hidden" name="language" value={t.language} />
      {Array.from({ length: t.variables }, (_, i) => (
        <label key={i} className="block">
          <span className="mb-1.5 block text-sm font-medium">Blank {i + 1}</span>
          <input name="values" required value={values[i] ?? ''} onChange={(e) => { const next = [...values]; next[i] = e.target.value; setValues(next); }} className="w-full border px-3 py-2" />
        </label>
      ))}
      <p className="vh-test-answer text-sm">{preview}</p>
      <button type="submit" className="btn-primary w-fit">Send template</button>
    </form>
  );
}
