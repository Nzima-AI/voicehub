import twilio from 'twilio';
import { requireIntegration } from './integrations';

// Created on first use: the SDK throws at construction without credentials,
// which would take down every route that imports this module.
let cached: ReturnType<typeof twilio> | null = null;
function client() {
  requireIntegration('twilio', 'Twilio isn’t connected yet. Add TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN to search and buy numbers.');
  return (cached ??= twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN));
}

export interface AvailableNumber {
  phoneNumber: string; // E.164
  friendlyName: string;
  locality: string | null;
}

/** Searches Twilio's available South African numbers by area code (e.g. "11" for Johannesburg). */
export async function searchAvailableNumbers(areaCode?: string): Promise<AvailableNumber[]> {
  const results = await client().availablePhoneNumbers('ZA').local.list({
    areaCode: areaCode ? Number(areaCode) : undefined,
    limit: 15,
  });

  return results.map((r) => ({
    phoneNumber: r.phoneNumber,
    friendlyName: r.friendlyName,
    locality: r.locality ?? null,
  }));
}

/**
 * Buys a number AND points its voice webhook at the Runtime in the same
 * step — this is what actually closes the "manual provisioning" gap: a
 * tenant no longer needs to touch the Twilio console at all. Also sets the
 * status callback so the dial-tick cron's no-answer/busy handling works on
 * inbound numbers too, not just outbound campaign calls.
 */
export async function purchaseNumber(phoneNumber: string): Promise<string> {
  const runtimeBase = process.env.RUNTIME_PUBLIC_URL;
  if (!runtimeBase) throw new Error('RUNTIME_PUBLIC_URL is not configured — cannot configure the new number.');

  const purchased = await client().incomingPhoneNumbers.create({
    phoneNumber,
    voiceUrl: `${runtimeBase}/voice/incoming`,
    voiceMethod: 'POST',
    statusCallback: `${runtimeBase}/voice/status`,
    statusCallbackMethod: 'POST',
  });

  return purchased.phoneNumber; // E.164, confirmed by Twilio
}
