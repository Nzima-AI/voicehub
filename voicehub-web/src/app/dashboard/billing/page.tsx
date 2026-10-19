import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { PRICING_TIERS } from '@/lib/pricing';

export default async function BillingPage() {
  const session = await getServerSession(authOptions);
  const accountId = (session as any).activeAccountId;

  const subscription = await db.subscription.findUnique({ where: { accountId } });

  return (
    <div>
      <h1 className="text-2xl font-bold text-teal-900 mb-2">Billing</h1>
      <p className="text-sm text-slate-500 mb-8">
        Current plan: <span className="font-semibold text-teal-900">{subscription?.plan ?? 'STARTER'}</span>
        {' · '}Status: {subscription?.status ?? 'TRIALING'}
      </p>

      <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
        {PRICING_TIERS.map((tier) => (
          <div key={tier.tier} className="border border-slate-200 bg-white rounded-lg p-4 flex flex-col">
            <h3 className="font-semibold text-teal-900">{tier.label}</h3>
            <p className="text-xl font-bold my-1">
              {tier.priceZarPerMonth !== null ? `R${tier.priceZarPerMonth}` : 'Custom'}
            </p>
            {tier.priceZarPerMonth !== null ? (
              <form action="/api/billing/checkout" method="POST" className="mt-auto">
                <input type="hidden" name="accountId" value={accountId} />
                <input type="hidden" name="plan" value={tier.tier} />
                <button
                  type="submit"
                  className="w-full text-sm bg-teal-900 text-white rounded-md py-2 mt-3"
                  disabled={subscription?.plan === tier.tier}
                >
                  {subscription?.plan === tier.tier ? 'Current plan' : 'Switch to this plan'}
                </button>
              </form>
            ) : (
              <a href="mailto:hello@nzimasolutions.co.za" className="text-sm text-center border border-teal-900 text-teal-900 rounded-md py-2 mt-auto">
                Contact sales
              </a>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
