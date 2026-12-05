import { getConnection } from './connections';
import { checkWebhookUrl } from './apiKeys';

/**
 * Order lookups against the workspace's own shop, for the lookup_order tool.
 * Full details (items, tracking) only go to someone who gives the order's
 * email or phone; anyone else hears just the order's status.
 */
export interface OrderAnswer { found: boolean; message?: string; order?: Record<string, unknown> }

const digits = (v: string) => v.replace(/\D/g, '').replace(/^0(?=\d{9}$)/, '27');
function matchesContact(given: string | undefined, email?: string | null, phone?: string | null) {
  if (!given?.trim()) return false;
  const g = given.trim().toLowerCase();
  if (email && g === email.toLowerCase()) return true;
  return Boolean(phone) && digits(g).length >= 9 && digits(phone!).endsWith(digits(g).slice(-9));
}

export async function lookupOrder(accountId: string, orderNumber: string, contact?: string): Promise<OrderAnswer> {
  const number = String(orderNumber ?? '').replace(/[^\w-]/g, '');
  if (!number) return { found: false, message: 'Ask the customer for their order number.' };
  const shopify = await getConnection<{ shop: string }, { token: string }>(accountId, 'shopify');
  if (shopify) return shopifyOrder(shopify.config.shop, shopify.secret.token, number, contact);
  const woo = await getConnection<{ url: string }, { key: string; secret: string }>(accountId, 'woocommerce');
  if (woo) return wooOrder(woo.config.url, woo.secret.key, woo.secret.secret, number, contact);
  return { found: false, message: 'No shop is connected, so orders can’t be looked up. Offer to pass the customer to the team.' };
}

const SHOPIFY_QUERY = `query($q: String!) { orders(first: 1, query: $q) { nodes {
  name createdAt cancelledAt displayFinancialStatus displayFulfillmentStatus email phone
  customer { firstName phone email }
  lineItems(first: 10) { nodes { name quantity } }
  fulfillments(first: 5) { status estimatedDeliveryAt trackingInfo(first: 3) { company number url } }
  totalPriceSet { shopMoney { amount currencyCode } }
} } }`;

export async function shopifyRequest(shop: string, token: string, query: string, variables: Record<string, unknown> = {}) {
  const res = await fetch(`https://${shop}/admin/api/2024-10/graphql.json`, {
    method: 'POST',
    headers: { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Shopify answered ${res.status}`);
  const body = await res.json();
  if (body.errors?.length) throw new Error(body.errors[0].message ?? 'Shopify returned an error');
  return body.data;
}

async function shopifyOrder(shop: string, token: string, number: string, contact?: string): Promise<OrderAnswer> {
  try {
    const data = await shopifyRequest(shop, token, SHOPIFY_QUERY, { q: `name:#${number.replace(/^#/, '')}` });
    const o = data.orders.nodes[0];
    if (!o) return { found: false, message: `There’s no order ${number}. Check the number with the customer.` };
    const status = o.cancelledAt ? 'cancelled' : `${String(o.displayFulfillmentStatus).toLowerCase().replace(/_/g, ' ')}, payment ${String(o.displayFinancialStatus).toLowerCase().replace(/_/g, ' ')}`;
    if (!matchesContact(contact, o.email ?? o.customer?.email, o.phone ?? o.customer?.phone)) {
      return { found: true, order: { number: o.name, status }, message: 'Only the status can be shared. For items or tracking, ask for the email or phone number on the order.' };
    }
    return {
      found: true,
      order: {
        number: o.name, placed: o.createdAt, status, customer_first_name: o.customer?.firstName ?? null,
        items: o.lineItems.nodes.map((i: any) => `${i.quantity} × ${i.name}`),
        total: `${o.totalPriceSet.shopMoney.amount} ${o.totalPriceSet.shopMoney.currencyCode}`,
        deliveries: o.fulfillments.map((f: any) => ({ status: f.status, estimated: f.estimatedDeliveryAt, tracking: f.trackingInfo })),
      },
    };
  } catch (err) {
    console.error('[stores] Shopify lookup failed:', err);
    return { found: false, message: 'The shop couldn’t be reached just now. Offer to pass the customer to the team.' };
  }
}

export async function wooRequest(url: string, key: string, secret: string, path: string) {
  const blocked = await checkWebhookUrl(url);
  if (blocked) throw new Error(blocked);
  const res = await fetch(`${url.replace(/\/$/, '')}/wp-json/wc/v3${path}`, {
    headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}` },
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`WooCommerce answered ${res.status}`);
  return res.json();
}

async function wooOrder(url: string, key: string, secret: string, number: string, contact?: string): Promise<OrderAnswer> {
  try {
    let o = /^\d+$/.test(number) ? await wooRequest(url, key, secret, `/orders/${number}`) : null;
    if (!o) o = ((await wooRequest(url, key, secret, `/orders?search=${encodeURIComponent(number)}&per_page=1`)) ?? [])[0];
    if (!o) return { found: false, message: `There’s no order ${number}. Check the number with the customer.` };
    const status = String(o.status).replace(/-/g, ' ');
    if (!matchesContact(contact, o.billing?.email, o.billing?.phone)) {
      return { found: true, order: { number: o.number, status }, message: 'Only the status can be shared. For items or delivery details, ask for the email or phone number on the order.' };
    }
    return {
      found: true,
      order: {
        number: o.number, placed: o.date_created, status, customer_first_name: o.billing?.first_name ?? null,
        items: (o.line_items ?? []).map((i: any) => `${i.quantity} × ${i.name}`),
        total: `${o.total} ${o.currency}`,
        shipping: (o.shipping_lines ?? []).map((s: any) => s.method_title),
      },
    };
  } catch (err) {
    console.error('[stores] WooCommerce lookup failed:', err);
    return { found: false, message: 'The shop couldn’t be reached just now. Offer to pass the customer to the team.' };
  }
}
