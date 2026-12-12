import { createCipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';

export function issueBrowserVoiceTicket(origin: string, agent: object, runtime: string, secret: string) {
  const url = new URL('/voice-preview', runtime);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';

  const iv = randomBytes(12);
  const key = createHash('sha256').update('voice-preview:' + secret).digest();
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const payload = JSON.stringify({ id: randomUUID(), origin, expires: Date.now() + 60_000, agent });
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  return { url: url.href, ticket: Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url') };
}
