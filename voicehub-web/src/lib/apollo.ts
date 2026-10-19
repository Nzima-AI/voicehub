const APOLLO_BASE_URL = 'https://api.apollo.io/v1';

export interface ApolloSearchFilters {
  /** Free-text job titles, e.g. ["Owner", "Operations Manager"] */
  personTitles?: string[];
  /** Company domains or names */
  organizationNames?: string[];
  /** e.g. ["South Africa"] */
  locations?: string[];
  /** Apollo's own industry/keyword tags */
  keywords?: string;
  page?: number;
  perPage?: number;
}

export interface ApolloLead {
  apolloPersonId: string;
  name: string;
  title: string | null;
  company: string | null;
  email: string | null;
  phone: string | null; // E.164 if Apollo could resolve one, else null — see note below
}

/**
 * Apollo's people-search endpoint returns contact records but usually
 * doesn't include a direct-dial phone number unless the account has phone
 * data enabled/enriched — that's a separate, often credit-metered step on
 * Apollo's side (their "reveal"/enrichment flow). This client surfaces
 * whatever Apollo's search response includes; the campaign creation UI
 * filters out leads with no phone number, since there's nothing to dial.
 */
export async function searchApolloPeople(apiKey: string, filters: ApolloSearchFilters): Promise<ApolloLead[]> {
  const res = await fetch(`${APOLLO_BASE_URL}/mixed_people/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey },
    body: JSON.stringify({
      person_titles: filters.personTitles,
      organization_names: filters.organizationNames,
      person_locations: filters.locations,
      q_keywords: filters.keywords,
      page: filters.page ?? 1,
      per_page: filters.perPage ?? 25,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Apollo search failed: ${res.status} ${text}`);
  }

  const data = await res.json();
  const people = data.people ?? [];

  return people.map((p: any): ApolloLead => ({
    apolloPersonId: p.id,
    name: [p.first_name, p.last_name].filter(Boolean).join(' ') || 'Unknown',
    title: p.title ?? null,
    company: p.organization?.name ?? null,
    email: p.email ?? null,
    phone: normalizePhone(p.sanitized_phone ?? p.phone_numbers?.[0]?.sanitized_number ?? null),
  }));
}

/** Best-effort E.164 normalization — Apollo's phone formats vary by country/source. */
function normalizePhone(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('0')) return null; // ambiguous without a known country code — skip rather than guess
  return `+${digits}`;
}

/**
 * Apollo's people-search results often omit a phone number even when one
 * exists on the record — it's frequently gated behind their separate
 * "match"/enrichment endpoint, which is credit-metered on most Apollo
 * plans. This is an explicit, per-lead action (not called automatically
 * for every search result) so a tenant controls how many of their Apollo
 * credits get spent revealing numbers.
 *
 * On some Apollo plans, phone reveal is asynchronous: the match response
 * comes back without the number yet, and Apollo POSTs it later to
 * `webhookUrl`. Passing one enables that path — see
 * /api/apollo/reveal-phone (creates a PendingPhoneReveal and gives Apollo
 * an unguessable per-request callback URL) and /api/apollo/webhook
 * (receives the callback and resolves it).
 */
export async function revealApolloPersonPhone(
  apiKey: string,
  apolloPersonId: string,
  webhookUrl?: string
): Promise<string | null> {
  const res = await fetch(`${APOLLO_BASE_URL}/people/match`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey },
    body: JSON.stringify({
      id: apolloPersonId,
      reveal_phone_number: true,
      ...(webhookUrl ? { webhook_url: webhookUrl } : {}),
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Apollo reveal failed: ${res.status} ${text}`);
  }

  const data = await res.json();
  const person = data.person;
  return normalizePhone(person?.sanitized_phone ?? person?.phone_numbers?.[0]?.sanitized_number ?? null);
}

/** Extracts a phone number from an Apollo async-reveal webhook payload — same field shape as the match response. */
export function extractPhoneFromWebhookPayload(payload: any): string | null {
  const person = payload?.person ?? payload;
  return normalizePhone(person?.sanitized_phone ?? person?.phone_numbers?.[0]?.sanitized_number ?? null);
}
