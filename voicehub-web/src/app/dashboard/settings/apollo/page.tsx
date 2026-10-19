import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasRole } from '@/lib/rbac';
import { redirect } from 'next/navigation';
import { encryptSecret } from '@/lib/secretCrypto';

export default async function ApolloSettingsPage() {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;
  const role = (session as any).accounts?.find((a: any) => a.accountId === accountId)?.role;
  const canManage = hasRole(role, 'ADMIN');

  const connection = await db.apolloConnection.findUnique({ where: { accountId } });

  async function saveKey(formData: FormData) {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');

    const apiKey = String(formData.get('apiKey') ?? '').trim();
    if (!apiKey) throw new Error('API key is required.');

    // Encrypted at rest — see src/lib/secretCrypto.ts. Never store the raw key.
    const encrypted = encryptSecret(apiKey);

    await db.apolloConnection.upsert({
      where: { accountId },
      create: { accountId, apiKey: encrypted },
      update: { apiKey: encrypted },
    });

    redirect('/dashboard/settings/apollo?saved=1');
  }

  async function disconnect() {
    'use server';
    if (!canManage) throw new Error('Insufficient permissions.');
    await db.apolloConnection.deleteMany({ where: { accountId } });
    redirect('/dashboard/settings/apollo?disconnected=1');
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-teal-900 mb-2">Apollo.io integration</h1>
      <p className="text-sm text-slate-500 mb-6">
        Connect your own Apollo account to search for leads directly from VoiceHub when building an
        outbound calling campaign. Your API key is used only to search on your behalf — never shared
        with other accounts.
      </p>

      <div className="max-w-md bg-white border border-slate-200 rounded-lg p-5">
        {connection ? (
          <>
            <p className="text-sm text-green-700 mb-4">✓ Connected</p>
            {canManage && (
              <form action={disconnect}>
                <button type="submit" className="text-sm text-red-600">Disconnect</button>
              </form>
            )}
          </>
        ) : canManage ? (
          <form action={saveKey} className="space-y-4">
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1">Apollo API key</span>
              <input
                name="apiKey" type="password" required
                className="w-full border border-slate-300 rounded-md px-3 py-2 font-mono text-sm"
                placeholder="Found under Apollo → Settings → Integrations → API"
              />
            </label>
            <button type="submit" className="bg-teal-900 text-white rounded-md px-5 py-2 font-medium">
              Connect
            </button>
          </form>
        ) : (
          <p className="text-sm text-slate-400">Not connected. Ask an account admin to connect Apollo.</p>
        )}
      </div>
    </div>
  );
}
