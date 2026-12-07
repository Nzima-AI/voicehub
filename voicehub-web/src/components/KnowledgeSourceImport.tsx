'use client';

import { useState } from 'react';

export default function KnowledgeSourceImport() {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  async function addSource() {
    if (!url.trim()) return;
    setBusy(true);
    setStatus('');
    try {
      const res = await fetch('/api/knowledge-bases/source', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: url.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const field = document.getElementById('knowledge-content');
      if (!(field instanceof HTMLTextAreaElement)) throw new Error('The knowledge base form is no longer open.');
      field.value = [field.value.trim(), `Source: ${data.title || data.url}\n${data.url}\n\n${data.text}`].filter(Boolean).join('\n\n');
      setUrl('');
      setStatus('Page added to the draft. Review the text, then save and index.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not import the page.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor="knowledge-source" className="text-sm font-medium">Import a public FAQ or product page</label>
      <div className="flex flex-wrap gap-2">
        <input id="knowledge-source" type="url" value={url} onChange={(event) => setUrl(event.target.value)}
          placeholder="https://company.example/help" className="min-w-0 flex-1 border rounded px-3 py-2" />
        <button type="button" className="btn-ghost" disabled={busy || !url.trim()} onClick={addSource}>
          {busy ? 'Reading…' : 'Add to draft'}
        </button>
      </div>
      {status && <p role="status" className="text-sm text-ink-muted">{status}</p>}
    </div>
  );
}
