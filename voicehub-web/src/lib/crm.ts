import { createHmac, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getConnection, saveConnection } from './connections';
import { CRM_OPTIONS, type CrmProvider } from './crmOptions';
import { publicHttpsUrl, requestPublicHttps } from './publicHttps';

const ZOHO_DOMAINS = ['com', 'com.au', 'eu', 'in', 'com.cn', 'jp', 'sa'];
const emailSchema = z.string().trim().email().max(254);
type CrmSecret = { accessToken?: string; clientId?: string; clientSecret?: string; refreshToken?: string; signingSecret?: string };
type CrmConfig = { url?: string; tenantId?: string };
export type CrmLookup = { found: boolean; reference?: string; status?: string };

function providerUrl(provider: CrmProvider, value: string) {
  const url = publicHttpsUrl(value);
  if (provider === 'webhook') return url.href;
  const host = url.hostname;
  const allowed = provider === 'salesforce' ? host.endsWith('.my.salesforce.com')
    : provider === 'dynamics' ? /^[a-z0-9-]+\.crm\d*\.dynamics\.com$/.test(host)
    : provider === 'pipedrive' ? host.endsWith('.pipedrive.com')
    : ZOHO_DOMAINS.some((suffix) => host === 'accounts.zoho.' + suffix) || host === 'accounts.zohocloud.ca';
  if (!allowed || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Enter the provider account URL, with no extra path or query.');
  }
  return url.origin;
}

export function crmSettings(provider: CrmProvider, fields: Record<string, unknown>) {
  const clean: Record<string, string> = {};
  for (const field of CRM_OPTIONS[provider].fields) {
    const value = z.string().trim().min(1).max(2048).parse(fields[field]);
    clean[field] = value;
  }
  const { url, tenantId, ...secret } = clean;
  if (tenantId && !z.string().uuid().safeParse(tenantId).success) throw new Error('Enter the Microsoft Entra tenant ID.');
  if (provider === 'webhook' && secret.signingSecret.length < 24) throw new Error('Use a signing secret of at least 24 characters.');
  return { config: { url: url ? providerUrl(provider, url) : undefined, tenantId }, secret };
}

const connectionKind = (provider: CrmProvider) => `crm_${provider}` as const;

export async function storeCrm(accountId: string, provider: CrmProvider, config: CrmConfig, secret: CrmSecret, createdBy: string | null) {
  await saveConnection(accountId, connectionKind(provider), CRM_OPTIONS[provider].label, config, secret, createdBy);
}

export async function lookupSavedCrm(accountId: string, provider: CrmProvider, input: { email: string; reference?: string }) {
  const connection = await getConnection<CrmConfig, CrmSecret>(accountId, connectionKind(provider));
  if (!connection) throw new Error('This CRM is not connected.');
  return lookupCrm(provider, connection.config, connection.secret, input);
}

async function jsonRequest(url: string, headers: Record<string, string> = {}, body?: string) {
  const result = await requestPublicHttps(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Accept: 'application/json', ...headers },
    body, maxBytes: 180_000,
  });
  if (result.status === 204) return {};
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`The provider returned HTTP ${result.status}. Check the selected account and read permissions.`);
  }
  try { return JSON.parse(result.body); }
  catch { throw new Error('The provider did not return JSON.'); }
}

async function exchangeToken(url: string, fields: Record<string, string | undefined>) {
  const body = new URLSearchParams(Object.entries(fields).filter((entry): entry is [string, string] => Boolean(entry[1]))).toString();
  const result = await jsonRequest(url, { 'Content-Type': 'application/x-www-form-urlencoded' }, body);
  if (typeof result.access_token !== 'string') throw new Error('The provider did not issue an access token. Check the credentials.');
  return result as { access_token: string; api_domain?: string };
}

const bearer = (accessToken: string | undefined) => ({ Authorization: `Bearer ${accessToken}` });
const queryUrl = (base: string, path: string, query: Record<string, string>) =>
  new URL(path + '?' + new URLSearchParams(query), base).href;

export async function lookupCrm(provider: CrmProvider, config: CrmConfig, secret: CrmSecret, input: { email: string; reference?: string }): Promise<CrmLookup> {
  const email = emailSchema.parse(input.email).toLowerCase();
  const reference = input.reference?.trim().slice(0, 60);
  const base = config.url ? providerUrl(provider, config.url) : '';
  if (provider !== 'hubspot' && !base) throw new Error('The provider URL is required.');

  switch (provider) {
    case 'hubspot': {
      const result = await jsonRequest('https://api.hubapi.com/crm/v3/objects/contacts/search', {
        ...bearer(secret.accessToken), 'Content-Type': 'application/json',
      }, JSON.stringify({ filterGroups: [{ filters: [{ propertyName: 'email', operator: 'EQ', value: email }] }], properties: ['email'], limit: 2 }));
      return { found: result.results?.some((row: { properties?: { email?: string } }) => row.properties?.email?.toLowerCase() === email) ?? false };
    }
    case 'salesforce': {
      const { access_token } = await exchangeToken(base + '/services/oauth2/token', {
        grant_type: 'client_credentials', client_id: secret.clientId, client_secret: secret.clientSecret,
      });
      const escaped = email.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      const result = await jsonRequest(queryUrl(base, '/services/data/v62.0/query', { q: `SELECT Id FROM Contact WHERE Email = '${escaped}' LIMIT 1` }), bearer(access_token));
      return { found: Boolean(result.records?.length) };
    }
    case 'dynamics': {
      const tenant = z.string().uuid().parse(config.tenantId);
      const { access_token } = await exchangeToken(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
        grant_type: 'client_credentials', client_id: secret.clientId, client_secret: secret.clientSecret, scope: base + '/.default',
      });
      const result = await jsonRequest(queryUrl(base, '/api/data/v9.2/contacts', {
        $select: 'contactid', $filter: `emailaddress1 eq '${email.replace(/'/g, "''")}'`, $top: '1',
      }), bearer(access_token));
      return { found: Boolean(result.value?.length) };
    }
    case 'zoho': {
      const { access_token, api_domain } = await exchangeToken(base + '/oauth/v2/token', {
        grant_type: 'refresh_token', refresh_token: secret.refreshToken, client_id: secret.clientId, client_secret: secret.clientSecret,
      });
      const api = publicHttpsUrl(api_domain ?? '');
      if (!/^(www|sandbox|developer)\.zohoapis\.(com|com\.au|eu|in|com\.cn|jp|sa|ca)$/.test(api.hostname)) {
        throw new Error('Zoho returned an unrecognised CRM API region.');
      }
      const result = await jsonRequest(queryUrl(api.origin, '/crm/v8/Contacts/search', { email, fields: 'Email' }), {
        Authorization: 'Zoho-oauthtoken ' + access_token,
      });
      return { found: result.data?.some((row: { Email?: string }) => row.Email?.toLowerCase() === email) ?? false };
    }
    case 'pipedrive': {
      const result = await jsonRequest(queryUrl(base, '/api/v2/persons/search', {
        term: email, fields: 'email', exact_match: 'true', limit: '2',
      }), { 'x-api-token': secret.accessToken ?? '' });
      return { found: Boolean(result.data?.items?.length) };
    }
    case 'webhook': {
      const body = JSON.stringify({ operation: reference ? 'lookup_case' : 'lookup_contact', email, reference, requestId: randomUUID(), timestamp: new Date().toISOString() });
      const result = await jsonRequest(base, {
        'Content-Type': 'application/json',
        'X-VoiceHub-Tool-Signature': createHmac('sha256', secret.signingSecret ?? '').update(body).digest('hex'),
      }, body);
      return z.object({ found: z.boolean(), reference: z.string().max(60).optional(), status: z.string().max(100).optional() }).parse(result);
    }
  }
}
