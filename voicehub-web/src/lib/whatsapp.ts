import { requireIntegration } from './integrations';

const WHATSAPP_API_VERSION = process.env.WHATSAPP_API_VERSION || 'v19.0';

/** Sends a plain text WhatsApp message via Meta's Cloud API. */
export async function sendWhatsappMessage(phoneNumberId: string, to: string, text: string) {
  requireIntegration('whatsapp', 'WhatsApp isn’t connected yet. Add the WhatsApp Cloud API keys to send messages.');
  const url = `https://graph.facebook.com/${WHATSAPP_API_VERSION}/${phoneNumberId}/messages`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: text },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`WhatsApp send failed: ${res.status} ${errText}`);
  }
  return res.json();
}

/** Normalizes Meta's webhook phone format ("27871234567") to E.164 ("+27871234567"). */
export function toE164(rawNumber: string): string {
  return rawNumber.startsWith('+') ? rawNumber : `+${rawNumber}`;
}
