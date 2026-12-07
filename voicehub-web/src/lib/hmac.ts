import crypto from 'crypto';

const SECRET = process.env.RUNTIME_API_SECRET ?? '';

if (!SECRET && process.env.NODE_ENV === 'production') {
  // Fail loud in production rather than silently accepting unsigned runtime calls.
  console.error('[hmac] RUNTIME_API_SECRET is not set — runtime webhook verification will reject everything.');
}

/** Verifies the X-VoiceHub-Signature header the runtime sends on every call. */
export function verifyRuntimeSignature(rawBody: string, signatureHeader: string | null): boolean {
  if (!SECRET || !signatureHeader) return false;
  const expected = crypto.createHmac('sha256', SECRET).update(rawBody).digest('hex');
  // Constant-time compare to avoid timing side-channels.
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies Meta's X-Hub-Signature-256 header on incoming WhatsApp Cloud API
 * webhooks — format is "sha256=<hex>", HMAC'd over the raw request body
 * using your Meta app's secret (WHATSAPP_APP_SECRET, distinct from the
 * WHATSAPP_ACCESS_TOKEN used to send messages).
 */
export function verifyWhatsappSignature(rawBody: string, signatureHeader: string | null): boolean {
  if (!signatureHeader?.startsWith('sha256=')) return false;
  const appSecret = process.env.WHATSAPP_APP_SECRET ?? '';
  if (!appSecret) {
    console.error('[hmac] WHATSAPP_APP_SECRET is not set — rejecting all WhatsApp webhooks.');
    return false;
  }

  const expected = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const provided = signatureHeader.slice('sha256='.length);

  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
