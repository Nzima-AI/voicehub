'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface AvailableNumber { phoneNumber: string; friendlyName: string; locality: string | null }
interface AgentOption { id: string; name: string }

export default function NumberBuyer({ agents }: { agents: AgentOption[] }) {
  const router = useRouter();
  const [areaCode, setAreaCode] = useState('');
  const [results, setResults] = useState<AvailableNumber[]>([]);
  const [loading, setLoading] = useState(false);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [agentId, setAgentId] = useState('');

  async function search() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/numbers/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ areaCode: areaCode || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Search failed');
      setResults(data.numbers);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function buy(phoneNumber: string) {
    setPurchasing(phoneNumber);
    setError(null);
    try {
      const res = await fetch('/api/numbers/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber, agentId: agentId || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Purchase failed');
      setResults((r) => r.filter((n) => n.phoneNumber !== phoneNumber));
      router.refresh(); // reload the server-rendered numbers table above
    } catch (err: any) {
      setError(err.message);
    } finally {
      setPurchasing(null);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <h2 className="font-semibold text-teal-900 mb-1">Buy a new number</h2>
      <p className="text-xs text-slate-400 mb-3">
        Purchased directly through Twilio and configured automatically — no manual console step needed.
      </p>

      <div className="flex gap-2 mb-3">
        <input
          placeholder="Area code (optional, e.g. 11 for Johannesburg)" value={areaCode}
          onChange={(e) => setAreaCode(e.target.value)}
          className="border border-slate-300 rounded-md px-3 py-2 text-sm flex-1"
        />
        <select
          value={agentId} onChange={(e) => setAgentId(e.target.value)}
          className="border border-slate-300 rounded-md px-3 py-2 text-sm"
        >
          <option value="">No agent yet (assign later)</option>
          {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <button
          type="button" onClick={search} disabled={loading}
          className="bg-teal-900 text-white rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {loading ? 'Searching...' : 'Search'}
        </button>
      </div>

      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}

      {results.length > 0 && (
        <div className="border border-slate-100 rounded-md divide-y divide-slate-50">
          {results.map((n) => (
            <div key={n.phoneNumber} className="flex items-center justify-between p-2 text-sm">
              <span className="font-mono">{n.phoneNumber}</span>
              <span className="text-slate-400">{n.locality ?? n.friendlyName}</span>
              <button
                type="button" onClick={() => buy(n.phoneNumber)} disabled={purchasing === n.phoneNumber}
                className="bg-orange-500 text-white text-xs rounded-md px-3 py-1 disabled:opacity-50"
              >
                {purchasing === n.phoneNumber ? 'Buying...' : 'Buy'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
