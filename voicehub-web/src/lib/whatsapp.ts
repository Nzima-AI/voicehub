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

export interface WhatsappTemplate { name: string; language: string; body: string; variables: number }

/**
 * Approved message templates, the only way to message a customer after
 * Meta's 24-hour window closes. Needs WHATSAPP_BUSINESS_ACCOUNT_ID; an empty
 * list when it isn't set or Meta can't be reached.
 */
export async function listWhatsappTemplates(): Promise<WhatsappTemplate[]> {
  const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
  if (!waba || !process.env.WHATSAPP_ACCESS_TOKEN) return [];
  try {
    const res = await fetch(`https://graph.facebook.com/${WHATSAPP_API_VERSION}/${waba}/message_templates?status=APPROVED&fields=name,language,components&limit=100`, {
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}` },
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.data ?? []).flatMap((t: any) => {
      const body = (t.components ?? []).find((c: any) => c.type === 'BODY')?.text as string | undefined;
      // templates with header media or buttons that need values aren't offered here
      const needsMore = (t.components ?? []).some((c: any) => (c.type === 'HEADER' && c.format !== 'TEXT') || (c.type === 'HEADER' && /\{\{\d+\}\}/.test(c.text ?? '')));
      if (!body || needsMore) return [];
      return [{ name: t.name, language: t.language, body, variables: new Set(body.match(/\{\{\d+\}\}/g) ?? []).size }];
    });
  } catch {
    return [];
  }
}

export const fillTemplate = (body: string, values: string[]) => body.replace(/\{\{(\d+)\}\}/g, (_, n) => values[Number(n) - 1] ?? '');

export async function sendWhatsappTemplate(phoneNumberId: string, to: string, name: string, language: string, values: string[]) {
  requireIntegration('whatsapp', 'WhatsApp isn’t connected yet.');
  const res = await fetch(`https://graph.facebook.com/${WHATSAPP_API_VERSION}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to, type: 'template',
      template: {
        name, language: { code: language },
        ...(values.length ? { components: [{ type: 'body', parameters: values.map((text) => ({ type: 'text', text })) }] } : {}),
      },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp template send failed: ${res.status} ${await res.text().catch(() => '')}`);
  return res.json();
}
