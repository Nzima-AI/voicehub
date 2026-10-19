'use client';

import { useState } from 'react';
import { ApolloLead } from '@/lib/apollo';

interface AgentOption { id: string; name: string }
interface NumberOption { id: string; e164: string; label: string | null }

export default function CampaignLeadPicker({
  action,
  agents,
  numbers,
}: {
  action: (formData: FormData) => Promise<void>;
  agents: AgentOption[];
  numbers: NumberOption[];
}) {
  const [titles, setTitles] = useState('');
  const [locations, setLocations] = useState('South Africa');
  const [keywords, setKeywords] = useState('');
  const [results, setResults] = useState<ApolloLead[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [revealing, setRevealing] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  async function runSearch() {
    setLoading(true);
    setSearchError(null);
    try {
      const res = await fetch('/api/apollo/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personTitles: titles.split(',').map((s) => s.trim()).filter(Boolean),
          locations: locations.split(',').map((s) => s.trim()).filter(Boolean),
          keywords: keywords || undefined,
          perPage: 25,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Search failed');

      setResults(data.leads);
      setSelected({});
    } catch (err: any) {
      setSearchError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function revealPhone(apolloPersonId: string) {
    setRevealing(apolloPersonId);
    try {
      const res = await fetch('/api/apollo/reveal-phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apolloPersonId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reveal failed');

      if (data.phone) {
        setResults((rs) => rs.map((l) => (l.apolloPersonId === apolloPersonId ? { ...l, phone: data.phone } : l)));
        return;
      }

      if (data.pending) {
        // Apollo's plan reveals this one asynchronously — poll for up to
        // ~30s (Apollo's own callback timing isn't documented precisely).
        setSearchError(data.note);
        await pollForRevealResult(apolloPersonId, data.pendingId);
      } else {
        setSearchError('No phone number available for this contact.');
      }
    } catch (err: any) {
      setSearchError(err.message);
    } finally {
      setRevealing(null);
    }
  }

  async function pollForRevealResult(apolloPersonId: string, pendingId: string, attempt = 0) {
    if (attempt >= 10) {
      setSearchError('Apollo has not revealed a number for this contact yet — try again in a few minutes.');
      return;
    }
    await new Promise((r) => setTimeout(r, 3000));

    const res = await fetch(`/api/apollo/reveal-status?pendingId=${pendingId}`);
    const data = await res.json();

    if (data.status === 'RESOLVED' && data.phone) {
      setResults((rs) => rs.map((l) => (l.apolloPersonId === apolloPersonId ? { ...l, phone: data.phone } : l)));
      setSearchError(null);
    } else if (data.status === 'PENDING') {
      await pollForRevealResult(apolloPersonId, pendingId, attempt + 1);
    } else {
      setSearchError('Apollo had no phone number for this contact.');
    }
  }

  function toggle(id: string) {
    setSelected((s) => ({ ...s, [id]: !s[id] }));
  }

  const selectedLeads = results.filter((l) => selected[l.apolloPersonId]);

  function handleSubmit(formData: FormData) {
    formData.set('selectedLeadsJson', JSON.stringify(selectedLeads));
    return action(formData);
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="font-semibold text-teal-900 mb-3">1. Search Apollo for leads</h2>
        <div className="grid gap-3 md:grid-cols-3 mb-3">
          <input
            placeholder="Job titles, comma-separated" value={titles}
            onChange={(e) => setTitles(e.target.value)}
            className="border border-slate-300 rounded-md px-3 py-2 text-sm"
          />
          <input
            placeholder="Locations, comma-separated" value={locations}
            onChange={(e) => setLocations(e.target.value)}
            className="border border-slate-300 rounded-md px-3 py-2 text-sm"
          />
          <input
            placeholder="Keywords (industry, etc.)" value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            className="border border-slate-300 rounded-md px-3 py-2 text-sm"
          />
        </div>
        <button
          type="button" onClick={runSearch} disabled={loading}
          className="bg-teal-900 text-white rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {loading ? 'Searching...' : 'Search'}
        </button>
        {searchError && <p className="text-sm text-red-600 mt-2">{searchError}</p>}

        {results.length > 0 && (
          <div className="mt-4 max-h-64 overflow-y-auto border border-slate-100 rounded-md">
            {results.map((lead) => (
              <div key={lead.apolloPersonId} className="flex items-center gap-3 p-2 border-b border-slate-50 text-sm">
                <input
                  type="checkbox" checked={!!selected[lead.apolloPersonId]}
                  disabled={!lead.phone}
                  onChange={() => toggle(lead.apolloPersonId)}
                />
                <span className="flex-1">
                  <span className="font-medium">{lead.name}</span>
                  {lead.title && <span className="text-slate-500"> — {lead.title}</span>}
                  {lead.company && <span className="text-slate-400"> at {lead.company}</span>}
                </span>
                {lead.phone ? (
                  <span className="font-mono text-xs text-slate-400">{lead.phone}</span>
                ) : (
                  <button
                    type="button" onClick={() => revealPhone(lead.apolloPersonId)}
                    disabled={revealing === lead.apolloPersonId}
                    className="text-xs text-teal-700 border border-teal-200 rounded-md px-2 py-1 disabled:opacity-50"
                  >
                    {revealing === lead.apolloPersonId ? 'Revealing...' : 'Reveal phone'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {results.length === 0 && !loading && (
          <p className="text-xs text-slate-400 mt-3">
            Leads without a phone number can have one revealed individually — this may use Apollo credits
            depending on your plan, so it's not done automatically for the whole list.
          </p>
        )}
      </div>

      <form action={handleSubmit} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h2 className="font-semibold text-teal-900 mb-1">2. Configure the campaign</h2>
        <p className="text-sm text-slate-500 mb-3">{selectedLeads.length} lead(s) selected above.</p>

        <label className="block">
          <span className="block text-sm font-medium text-slate-700 mb-1">Campaign name</span>
          <input name="name" required className="w-full border border-slate-300 rounded-md px-3 py-2" />
        </label>

        <label className="block">
          <span className="block text-sm font-medium text-slate-700 mb-1">Agent to place the calls</span>
          <select name="agentId" required className="w-full border border-slate-300 rounded-md px-3 py-2">
            {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="block text-sm font-medium text-slate-700 mb-1">Caller ID (your number)</span>
          <select name="callerNumberId" required className="w-full border border-slate-300 rounded-md px-3 py-2">
            {numbers.map((n) => <option key={n.id} value={n.id}>{n.label ?? n.e164} ({n.e164})</option>)}
          </select>
        </label>

        <div className="grid grid-cols-3 gap-3">
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">Max concurrent calls</span>
            <input name="maxConcurrentCalls" type="number" min={1} max={20} defaultValue={2} className="w-full border border-slate-300 rounded-md px-3 py-2" />
          </label>
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">Calls start (SA time)</span>
            <input name="callWindowStart" type="time" defaultValue="09:00" className="w-full border border-slate-300 rounded-md px-3 py-2" />
          </label>
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">Calls end (SA time)</span>
            <input name="callWindowEnd" type="time" defaultValue="17:00" className="w-full border border-slate-300 rounded-md px-3 py-2" />
          </label>
        </div>

        <label className="flex items-start gap-2 text-sm bg-amber-50 border border-amber-200 rounded-md p-3">
          <input type="checkbox" name="consentAcknowledged" required className="mt-0.5" />
          <span className="text-amber-900">
            I confirm there is a lawful basis to contact these leads by phone (e.g. legitimate interest,
            prior relationship, or consent) under POPIA, and that this list has been checked against any
            internal Do Not Contact records. This is not legal advice — check with your own advisor if unsure.
          </span>
        </label>

        <button
          type="submit" disabled={selectedLeads.length === 0}
          className="bg-orange-500 text-white rounded-md px-5 py-2 font-medium disabled:opacity-50"
        >
          Create campaign (draft)
        </button>
      </form>
    </div>
  );
}
