import crypto from 'crypto';
import dns from 'dns';

const PAYFAST_MERCHANT_ID = process.env.PAYFAST_MERCHANT_ID ?? '';
const PAYFAST_MERCHANT_KEY = process.env.PAYFAST_MERCHANT_KEY ?? '';
const PAYFAST_PASSPHRASE = process.env.PAYFAST_PASSPHRASE ?? '';
const IS_LIVE = process.env.PAYFAST_MODE === 'live';

const PAYFAST_BASE_URL = IS_LIVE
  ? 'https://www.payfast.co.za/eng/process'
  : 'https://sandbox.payfast.co.za/eng/process';

const PAYFAST_VALIDATE_URL = IS_LIVE
  ? 'https://www.payfast.co.za/eng/query/validate'
  : 'https://sandbox.payfast.co.za/eng/query/validate';

// Hostnames PayFast itself publishes as the source of ITN requests. Their
// IP ranges aren't published as static CIDR blocks, so the integration
// guide's recommended check is: resolve these hostnames right now and
// confirm the request's source IP matches one of the resulting addresses,
// rather than hardcoding IPs that can change without notice.
const PAYFAST_ITN_HOSTNAMES = [
  'www.payfast.co.za',
  'w1w.payfast.co.za',
  'w2w.payfast.co.za',
  'sandbox.payfast.co.za',
];

export const PAYFAST_IS_LIVE = IS_LIVE;

/**
 * Whether checkout can run. Live mode also needs the passphrase: PayFast
 * rejects recurring (subscription) checkouts on a live account without one.
 */
export function payfastReady(): { ok: true } | { ok: false; reason: string } {
  if (!PAYFAST_MERCHANT_ID || !PAYFAST_MERCHANT_KEY) {
    return { ok: false, reason: 'PayFast isn’t connected yet. Add PAYFAST_MERCHANT_ID and PAYFAST_MERCHANT_KEY.' };
  }
  if (IS_LIVE && !PAYFAST_PASSPHRASE) {
    return { ok: false, reason: 'Live PayFast subscriptions need PAYFAST_PASSPHRASE (set the same passphrase in your PayFast dashboard).' };
  }
  return { ok: true };
}

/** True when an ITN names our own merchant account. */
export function isOwnMerchant(merchantId: string | undefined): boolean {
  return !!merchantId && merchantId === PAYFAST_MERCHANT_ID;
}

interface CheckoutParams {
  accountId: string;
  planTier: string;
  amountZar: number;
  itemName: string;
  returnUrl: string;
  cancelUrl: string;
  notifyUrl: string;
  buyerEmail: string;
  /** false for a once-off payment (a pay-as-you-go top-up); monthly otherwise */
  recurring?: boolean;
}

/**
 * PayFast signs by concatenating all non-empty fields, in the exact order
 * they're added (NOT alphabetical — this trips people up), URL-encoding each
 * value, then MD5-hashing the resulting query string (+ passphrase if set).
 * We build the field order once here so generation and verification can't drift.
 */
function buildSignatureBase(fields: Record<string, string>): string {
  return Object.entries(fields)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(value.trim()).replace(/%20/g, '+')}`)
    .join('&');
}

function sign(fields: Record<string, string>): string {
  let base = buildSignatureBase(fields);
  if (PAYFAST_PASSPHRASE) {
    base += `&passphrase=${encodeURIComponent(PAYFAST_PASSPHRASE.trim()).replace(/%20/g, '+')}`;
  }
  return crypto.createHash('md5').update(base).digest('hex');
}

/**
 * Builds the redirect URL to send a customer to PayFast's hosted checkout.
 * The chosen plan tier rides along in `custom_str1` so the ITN handler can
 * activate the *correct* plan on payment success instead of guessing. The
 * subscription fields come last, the order PayFast signs them in.
 */
export function buildPayfastCheckoutUrl(params: CheckoutParams): string {
  const fields: Record<string, string> = {
    merchant_id: PAYFAST_MERCHANT_ID,
    merchant_key: PAYFAST_MERCHANT_KEY,
    return_url: params.returnUrl,
    cancel_url: params.cancelUrl,
    notify_url: params.notifyUrl,
    email_address: params.buyerEmail,
    m_payment_id: params.accountId,
    amount: params.amountZar.toFixed(2),
    item_name: params.itemName,
    custom_str1: params.planTier,
    // A monthly subscription that runs until cancelled: PayFast charges the
    // card each month and sends an ITN for every payment.
    ...(params.recurring === false ? {} : {
      subscription_type: '1',
      recurring_amount: params.amountZar.toFixed(2),
      frequency: '3',
      cycles: '0',
    }),
  };

  const signature = sign(fields);
  const query = new URLSearchParams({ ...fields, signature }).toString();
  return `${PAYFAST_BASE_URL}?${query}`;
}

// PHP's urlencode, which PayFast uses on its side: also encodes ! ' ( ) * ~.
const phpUrlencode = (value: string) =>
  encodeURIComponent(value)
    .replace(/[!'()*~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, '+');

/**
 * Verifies an incoming ITN payload's signature. Step 1 of 3 — see the other two below.
 * Unlike checkout, PayFast signs an ITN over every field it posts, empty ones
 * included, in the order posted, so this can't reuse sign(), which skips blanks.
 */
export function verifyPayfastItnSignature(payload: Record<string, string>): boolean {
  const { signature, ...rest } = payload;
  if (!signature) return false;
  let base = Object.entries(rest)
    .map(([key, value]) => `${key}=${phpUrlencode(value.trim())}`)
    .join('&');
  if (PAYFAST_PASSPHRASE) base += `&passphrase=${phpUrlencode(PAYFAST_PASSPHRASE.trim())}`;
  return crypto.createHash('md5').update(base).digest('hex') === signature;
}

/**
 * Step 2 of 3: confirm the ITN actually came from a PayFast server by
 * resolving their published hostnames right now and checking the request's
 * source IP against the result. DNS resolution result is cached briefly
 * since ITNs can arrive in bursts and repeated lookups add latency for no
 * benefit within the same minute.
 */
let cachedValidIps: { ips: Set<string>; expiresAt: number } | null = null;
const IP_CACHE_TTL_MS = 60_000;

async function resolvePayfastIps(): Promise<Set<string>> {
  if (cachedValidIps && cachedValidIps.expiresAt > Date.now()) return cachedValidIps.ips;

  const ips = new Set<string>();
  await Promise.all(
    PAYFAST_ITN_HOSTNAMES.map(
      (host) =>
        new Promise<void>((resolve) => {
          dns.lookup(host, { all: true }, (err, addresses) => {
            if (!err) addresses.forEach((a) => ips.add(a.address));
            resolve(); // never let one bad lookup fail the whole set
          });
        })
    )
  );

  cachedValidIps = { ips, expiresAt: Date.now() + IP_CACHE_TTL_MS };
  return ips;
}

export async function isValidPayfastSourceIp(sourceIp: string): Promise<boolean> {
  // Local/dev/tunnelled requests won't have a real PayFast source IP —
  // skip the check outside production so sandbox testing isn't blocked.
  if (!IS_LIVE) return true;
  const validIps = await resolvePayfastIps();
  return validIps.has(sourceIp);
}

/**
 * Step 3 of 3: post the exact payload back to PayFast's `validate` endpoint
 * and require a literal "VALID" response before trusting the notification
 * enough to activate billing. This is the step that catches a replayed or
 * hand-crafted request that happens to have a correct signature computed
 * from a leaked passphrase.
 */
export async function confirmItnWithPayfast(rawBody: string): Promise<boolean> {
  try {
    const res = await fetch(PAYFAST_VALIDATE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: rawBody,
    });
    const text = (await res.text()).trim();
    return text === 'VALID';
  } catch {
    return false;
  }
}

/**
 * Cancels a recurring subscription through PayFast's API. The API signs
 * differently from checkout: header fields plus the passphrase, sorted by
 * name, URL-encoded and MD5-hashed. Sandbox calls take `?testing=true`.
 */
export async function cancelPayfastSubscription(token: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  const ready = payfastReady();
  if (!ready.ok) return ready;
  const headers: Record<string, string> = {
    'merchant-id': PAYFAST_MERCHANT_ID,
    version: 'v1',
    timestamp: new Date().toISOString().slice(0, 19),
  };
  const signed: Record<string, string> = { ...headers, ...(PAYFAST_PASSPHRASE ? { passphrase: PAYFAST_PASSPHRASE.trim() } : {}) };
  const base = Object.keys(signed).sort().map((key) => `${key}=${phpUrlencode(signed[key])}`).join('&');
  headers.signature = crypto.createHash('md5').update(base).digest('hex');
  try {
    const res = await fetch(`https://api.payfast.co.za/subscriptions/${encodeURIComponent(token)}/cancel${IS_LIVE ? '' : '?testing=true'}`, {
      method: 'PUT', headers, signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { ok: true };
    const text = (await res.text()).slice(0, 200);
    console.error('[payfast] cancel failed', res.status, text);
    return { ok: false, reason: `PayFast answered ${res.status}.` };
  } catch (err) {
    console.error('[payfast] cancel failed', err);
    return { ok: false, reason: 'PayFast could not be reached.' };
  }
}
