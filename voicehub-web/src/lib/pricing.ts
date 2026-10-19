import { PlanTier } from '@prisma/client';

export interface PricingTier {
  tier: PlanTier;
  label: string;
  priceZarPerMonth: number | null; // null = custom/contact sales
  includedMinutes: number | null;  // null = unlimited
  features: string[];
}

export const PRICING_TIERS: PricingTier[] = [
  {
    tier: 'STARTER',
    label: 'Starter',
    priceZarPerMonth: 499,
    includedMinutes: 300,
    features: ['1 agent', '1 phone number', 'Web widget channel only', 'Email support'],
  },
  {
    tier: 'GROWTH',
    label: 'Growth',
    priceZarPerMonth: 1499,
    includedMinutes: 1500,
    features: ['3 agents', 'WhatsApp channel', 'Built-in CRM/leads', 'Priority email support'],
  },
  {
    tier: 'BUSINESS',
    label: 'Business',
    priceZarPerMonth: 4999,
    includedMinutes: 6000,
    features: ['Unlimited agents', 'Multi-agent handoff (Squads)', 'Priority SIP warm transfer', 'Phone support'],
  },
  {
    tier: 'ENTERPRISE',
    label: 'Enterprise',
    priceZarPerMonth: null,
    includedMinutes: null,
    features: ['Custom SLA', 'Dedicated runtime capacity', 'Custom compliance review', 'Volume-discounted per-minute rate'],
  },
  {
    tier: 'RESELLER',
    label: 'Reseller / Agency',
    priceZarPerMonth: null,
    includedMinutes: null,
    features: ['White-label branding', 'Per-sub-account billing', 'Revenue share'],
  },
];

/** Blended provider cost + platform markup, per active-talk minute, in ZAR. */
export const PER_MINUTE_OVERAGE_RATE_ZAR = {
  stt: 0.073,
  llm: 0.034,
  tts: 0.169,
  platformMarkup: 0.3,
  get total() {
    return this.stt + this.llm + this.tts + this.platformMarkup;
  },
};

export function getTierConfig(tier: PlanTier): PricingTier {
  const found = PRICING_TIERS.find((t) => t.tier === tier);
  if (!found) throw new Error(`Unknown plan tier: ${tier}`);
  return found;
}
