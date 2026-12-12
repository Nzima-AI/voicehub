'use client';

import { useState } from 'react';

export default function WidgetInstall({ appUrl, token, enabled }: { appUrl: string; token: string; enabled: boolean }) {
  const [color, setColor] = useState('#0b3b3c');
  const [notice, setNotice] = useState('');
  const snippet = `<script src="${appUrl}/widget.js"
  data-agent-token="${token}"
  data-api-base="${appUrl}"
  data-color="${color}"
  defer></script>`;

  async function copySnippet() {
    try {
      await navigator.clipboard.writeText(snippet);
      setNotice('Embed code copied.');
    } catch {
      setNotice('Select the embed code and copy it manually.');
    }
  }

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm">
        Brand color
        <input type="color" value={color} onChange={(event) => setColor(event.target.value)} />
      </label>
      <pre className="overflow-x-auto rounded-md bg-slate-900 p-4 text-xs text-slate-100">{snippet}</pre>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-ghost" type="button" onClick={copySnippet}>Copy embed code</button>
        {enabled && <a className="btn-ghost" href={`/widget/test?token=${encodeURIComponent(token)}&color=${encodeURIComponent(color)}`} target="_blank" rel="noopener noreferrer">Test website chat</a>}
        <span className="text-sm" role="status">{notice}</span>
      </div>
    </div>
  );
}
