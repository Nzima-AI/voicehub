import crypto from 'crypto';

const RETRY_DELAYS_MS = [250, 750, 2000]; // 3 attempts total

/**
 * Signs the outbound payload with the agent's own toolWebhookSecret (HMAC
 * SHA-256, hex) so a tenant can verify a request calling their webhook
 * genuinely came from VoiceHub — mirrors the same pattern the Runtime uses
 * signing its calls into this app (see src/lib/hmac.ts), just scoped per
 * agent instead of platform-wide since this crosses a tenant boundary.
 *
 * Retries on network failure or a non-2xx response, with backoff, so a
 * momentary blip on the tenant's side doesn't silently drop the tool call.
 */
export async function sendSignedToolWebhook(
  url: string,
  body: Record<string, unknown>,
  secret: string
): Promise<{ ok: boolean; status?: number; json?: any; error?: string }> {
  const payload = JSON.stringify(body);
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  let lastError = 'Unknown error';

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-VoiceHub-Tool-Signature': signature,
        },
        body: payload,
        signal: AbortSignal.timeout(5000),
      });

      if (res.ok) {
        return { ok: true, status: res.status, json: await res.json().catch(() => ({})) };
      }
      lastError = `Webhook returned ${res.status}`;
    } catch (err) {
      lastError = String(err);
    }

    if (attempt < RETRY_DELAYS_MS.length) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
    }
  }

  return { ok: false, error: lastError };
}
