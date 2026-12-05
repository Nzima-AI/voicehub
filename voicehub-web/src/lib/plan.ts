import { db } from './db';
import { getTierConfig, PRICING_TIERS, type PlanLimits } from './pricing';
import { notifyTeam } from './notify';

/**
 * The workspace's plan as it applies right now. A free trial gets Growth's
 * limits, so people can try WhatsApp before they pay.
 */
export async function getPlan(accountId: string) {
  const sub = await db.subscription.findUnique({ where: { accountId } });
  const status = sub?.status ?? 'TRIALING';
  const tier = getTierConfig(sub?.plan ?? 'STARTER');
  const limitsFrom = status === 'TRIALING' ? getTierConfig('GROWTH') : tier;
  const active = tier.tier === 'PAYG'
    ? (sub?.creditZar ?? 0) > 0
    : status === 'ACTIVE' || status === 'TRIALING' || (status === 'CANCELLED' && !!sub?.currentPeriodEnd && sub.currentPeriodEnd > new Date());
  // a negotiated plan carries its own name, limits and included minutes
  const custom = tier.tier === 'CUSTOM' ? await db.customPlan.findUnique({ where: { accountId } }) : null;
  if (custom) {
    return {
      tier: tier.tier, label: custom.name, status, subscription: sub, custom,
      limits: { agents: custom.agents, numbers: custom.numbers, whatsapp: custom.whatsapp, campaigns: custom.campaigns },
      includedMinutes: custom.includedMinutes || null,
      trial: false, active,
    };
  }
  return {
    tier: tier.tier, label: tier.label, status, subscription: sub, custom: null,
    limits: limitsFrom.limits, includedMinutes: limitsFrom.includedMinutes,
    trial: status === 'TRIALING', active,
  };
}

/** Calendar-month minutes used so far (BillingUsage is written per month by call_ended). */
export async function getUsage(accountId: string) {
  const now = new Date();
  const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const row = await db.billingUsage.findFirst({ where: { accountId, periodStart, periodEnd } });
  const plan = await getPlan(accountId);
  const used = row?.minutesUsed ?? 0;
  const included = plan.includedMinutes;
  return {
    used, included, periodStart, periodEnd, costZar: row?.costZar ?? 0,
    percent: included ? Math.min(999, Math.round((used / included) * 100)) : 0,
    overage: included ? Math.max(0, used - included) : 0,
  };
}

/** After each call: a one-time heads-up at 80% of the month's minutes, and again when they run out. */
export async function checkUsageWarning(accountId: string) {
  const usage = await getUsage(accountId);
  if (!usage.included || usage.percent < 80) return;
  const sub = await db.subscription.findUnique({ where: { accountId } });
  if (sub?.usageWarnedAt && sub.usageWarnedAt >= usage.periodStart) return;
  await db.subscription.upsert({
    where: { accountId }, create: { accountId, usageWarnedAt: new Date() }, update: { usageWarnedAt: new Date() },
  });
  await notifyTeam({
    accountId, kind: 'usage', minRole: 'ADMIN',
    title: `You’ve used ${usage.percent}% of this month’s call minutes`,
    body: `${Math.round(usage.used)} of ${usage.included} minutes. Minutes past your allowance are billed per minute; a bigger plan includes more.`,
    href: '/dashboard/billing',
  });
}

type Limited = keyof Pick<PlanLimits, 'agents' | 'numbers'>;

/** A plain-language reason if adding one more would go past the plan, else null. */
export async function overLimit(accountId: string, what: Limited): Promise<string | null> {
  const plan = await getPlan(accountId);
  const max = plan.limits[what];
  if (max === null) return null;
  const count = what === 'agents'
    ? await db.agent.count({ where: { accountId, isSample: false } })
    : await db.phoneNumber.count({ where: { accountId } });
  if (count < max) return null;
  if (plan.custom) return `Your plan includes ${max} ${what === 'agents' ? (max === 1 ? 'agent' : 'agents') : (max === 1 ? 'number' : 'numbers')}. Email us to raise it.`;
  const next = PRICING_TIERS.find((t) => t.limits[what] === null || (t.limits[what] ?? 0) > max);
  return `Your ${plan.trial ? 'trial' : plan.label} plan includes ${max} ${what === 'agents' ? (max === 1 ? 'agent' : 'agents') : (max === 1 ? 'number' : 'numbers')}. ${next ? `Upgrade to ${next.label} under Billing for more.` : ''}`.trim();
}

export async function featureAllowed(accountId: string, feature: 'whatsapp' | 'campaigns') {
  return (await getPlan(accountId)).limits[feature];
}
