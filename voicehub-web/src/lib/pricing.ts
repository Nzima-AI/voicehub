import { PlanTier } from '@prisma/client';

export interface PlanLimits {
  agents: number | null;   // null = unlimited
  numbers: number | null;
  whatsapp: boolean;
  campaigns: boolean;
}

export interface PricingTier {
  tier: PlanTier;
  label: string;
  priceZarPerMonth: number | null; // null = custom/contact sales
  includedMinutes: number | null;  // null = unlimited
  features: string[];
  limits: PlanLimits;
}

export const PRICING_TIERS: PricingTier[] = [
  {
    tier: 'STARTER',
    label: 'Starter',
    priceZarPerMonth: 499,
    includedMinutes: 300,
    features: ['1 agent', '1 phone number', 'Web widget channel only', 'Email support'],
    limits: { agents: 1, numbers: 1, whatsapp: false, campaigns: false },
  },
  {
    tier: 'GROWTH',
    label: 'Growth',
    priceZarPerMonth: 1499,
    includedMinutes: 1500,
    features: ['3 agents', 'WhatsApp channel', 'Built-in CRM/leads', 'Priority email support'],
    limits: { agents: 3, numbers: 3, whatsapp: true, campaigns: false },
  },
  {
    tier: 'BUSINESS',
    label: 'Business',
    priceZarPerMonth: 4999,
    includedMinutes: 6000,
    features: ['Unlimited agents', 'Multi-agent handoff (Squads)', 'Priority SIP warm transfer', 'Phone support'],
    limits: { agents: null, numbers: null, whatsapp: true, campaigns: true },
  },
  {
    tier: 'ENTERPRISE',
    label: 'Enterprise',
    priceZarPerMonth: null,
    includedMinutes: null,
    features: ['Custom SLA', 'Dedicated runtime capacity', 'Custom compliance review', 'Volume-discounted per-minute rate'],
    limits: { agents: null, numbers: null, whatsapp: true, campaigns: true },
  },
  {
    tier: 'RESELLER',
    label: 'Reseller / Agency',
    priceZarPerMonth: null,
    includedMinutes: null,
    features: ['White-label branding', 'Per-sub-account billing', 'Revenue share'],
    limits: { agents: null, numbers: null, whatsapp: true, campaigns: true },
  },
  {
    // prepaid credit, charged per call minute; see lib/credit.ts
    tier: 'PAYG',
    label: 'Pay as you go',
    priceZarPerMonth: null,
    includedMinutes: null,
    features: ['No monthly fee', 'Prepaid credit by card, from R200', '3 agents, 2 phone numbers', 'WhatsApp and web chat included'],
    limits: { agents: 3, numbers: 2, whatsapp: true, campaigns: false },
  },
  {
    // the workspace's own CustomPlan row holds the negotiated rate and limits (lib/customPlan.ts)
    tier: 'CUSTOM',
    label: 'Custom',
    priceZarPerMonth: null,
    includedMinutes: null,
    features: ['Your own per-minute rate', 'Volume pricing for high call loads', 'Monthly invoice, paid by EFT', 'Limits set to your team'],
    limits: { agents: null, numbers: null, whatsapp: true, campaigns: true },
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
