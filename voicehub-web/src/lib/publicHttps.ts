import { Resolver } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { checkServerIdentity } from 'node:tls';

export function publicHttpsUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.port || url.username || url.password ||
      isIP(url.hostname) || !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i.test(url.hostname)) {
    throw new Error('Use a public HTTPS URL without credentials or a custom port.');
  }
  return url;
}

function isPublicIPv4(address: string) {
  const [a, b, c] = address.split('.').map(Number);
  return isIP(address) === 4 &&
    a > 0 && a < 224 && ![10, 127].includes(a) &&
    !(a === 100 && b >= 64 && b <= 127) &&
    !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b <= 31) &&
    !(a === 192 && (b === 0 || b === 168 || (b === 88 && c === 99))) &&
    !(a === 198 && ([18, 19].includes(b) || (b === 51 && c === 100))) &&
    !(a === 203 && b === 0 && c === 113);
}

export async function requestPublicHttps(input: string, options: {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  maxBytes: number;
}) {
  const url = publicHttpsUrl(input);
  const resolver = new Resolver({ timeout: 2000, tries: 1 });
  const addresses = await resolver.resolve4(url.hostname);
  if (!addresses.length || !addresses.every(isPublicIPv4)) throw new Error('The URL must resolve to a public internet address.');

  // Pin the vetted IP while retaining the original Host and TLS identity.
  // Redirects are returned to the caller and never followed.
  return new Promise<{ status: number; contentType: string; body: string }>((resolve, reject) => {
    const req = request({
      hostname: addresses[0],
      servername: url.hostname,
      checkServerIdentity: (_, certificate) => checkServerIdentity(url.hostname, certificate),
      path: url.pathname + url.search,
      method: options.method ?? 'GET',
      headers: { ...options.headers, Host: url.host, 'Accept-Encoding': 'identity' },
      signal: AbortSignal.timeout(6000),
      agent: false,
    }, (response) => {
      const chunks: Buffer[] = [];
      let length = 0;
      response.on('data', (chunk: Buffer) => {
        length += chunk.length;
        if (length > options.maxBytes) {
          req.destroy(new Error('The remote response is too large.'));
          return;
        }
        chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => resolve({
        status: response.statusCode ?? 502,
        contentType: response.headers['content-type'] ?? '',
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    req.on('error', reject);
    req.end(options.body);
  });
}
