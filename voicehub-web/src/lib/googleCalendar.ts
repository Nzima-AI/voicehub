import { appUrl } from './signedLinks';
import { getConnection } from './connections';

/**
 * Google Calendar for bookings: the workspace connects once with OAuth
 * (offline access, so a refresh token is kept), then agents check free
 * times and add appointments. Times are South African (UTC+2, no DST).
 */
export const GOOGLE_SCOPES = ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.freebusy', 'openid', 'email'];
export const googleRedirectUri = () => `${appUrl()}/api/integrations/google/callback`;

export interface CalendarConfig { calendarId: string; minutes: number; start: string; end: string; days: string }
export const DEFAULT_CALENDAR_CONFIG: CalendarConfig = { calendarId: 'primary', minutes: 30, start: '08:00', end: '17:00', days: '1,2,3,4,5' };

export function googleAuthUrl(state: string) {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? '', redirect_uri: googleRedirectUri(), response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID ?? '', client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '', ...body }),
    signal: AbortSignal.timeout(8000),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Google token request failed: ${data.error ?? res.status}`);
  return data as { access_token: string; refresh_token?: string; id_token?: string };
}

export const exchangeGoogleCode = (code: string) => tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: googleRedirectUri() });

/** The email inside Google's id_token, read without verifying: it came straight from Google over TLS. */
export function emailFromIdToken(idToken?: string) {
  try { return JSON.parse(Buffer.from(idToken!.split('.')[1], 'base64url').toString()).email as string; } catch { return null; }
}

async function calendarFor(accountId: string) {
  const conn = await getConnection<CalendarConfig, { refresh_token: string }>(accountId, 'google_calendar');
  if (!conn) return null;
  const { access_token } = await tokenRequest({ refresh_token: conn.secret.refresh_token, grant_type: 'refresh_token' });
  return { config: { ...DEFAULT_CALENDAR_CONFIG, ...conn.config }, token: access_token };
}

const pad = (n: number) => String(n).padStart(2, '0');
const sast = (date: string, time: string) => new Date(`${date}T${time}:00+02:00`);
/** Today's date in South Africa, as YYYY-MM-DD. */
const todaySast = () => new Date(Date.now() + 2 * 3_600_000).toISOString().slice(0, 10);

/** Accepts YYYY-MM-DD, "today" or "tomorrow". */
function resolveDate(input: string) {
  const v = String(input ?? '').trim().toLowerCase();
  if (v === 'today' || !v) return todaySast();
  if (v === 'tomorrow') return new Date(Date.now() + 26 * 3_600_000).toISOString().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

async function busyTimes(token: string, calendarId: string, from: Date, to: Date) {
  const res = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: calendarId }] }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Google free/busy failed: ${res.status}`);
  const data = await res.json();
  return ((data.calendars?.[calendarId]?.busy ?? []) as { start: string; end: string }[]).map((b) => [new Date(b.start).getTime(), new Date(b.end).getTime()]);
}

function slotsFor(date: string, cfg: CalendarConfig) {
  const weekday = ((new Date(`${date}T12:00:00+02:00`).getUTCDay() + 6) % 7) + 1; // 1 = Monday
  if (!cfg.days.split(',').includes(String(weekday))) return [];
  const out: Date[] = [];
  for (let t = sast(date, cfg.start).getTime(); t + cfg.minutes * 60_000 <= sast(date, cfg.end).getTime(); t += cfg.minutes * 60_000) out.push(new Date(t));
  return out;
}
const label = (d: Date) => { const s = new Date(d.getTime() + 2 * 3_600_000); return `${pad(s.getUTCHours())}:${pad(s.getUTCMinutes())}`; };

export async function checkAvailability(accountId: string, dateInput: string) {
  const date = resolveDate(dateInput);
  if (!date) return { success: false, error: 'Give the date as YYYY-MM-DD, today or tomorrow.' };
  const cal = await calendarFor(accountId);
  if (!cal) return { success: false, error: 'No calendar is connected. Offer to take the customer’s details for the team to call back.' };
  const slots = slotsFor(date, cal.config).filter((s) => s.getTime() > Date.now() + 30 * 60_000);
  if (!slots.length) return { success: true, date, free_times: [], message: 'Nothing is open that day. Suggest another day.' };
  const busy = await busyTimes(cal.token, cal.config.calendarId, slots[0], new Date(slots[slots.length - 1].getTime() + cal.config.minutes * 60_000));
  const free = slots.filter((s) => !busy.some(([a, b]) => s.getTime() < b && s.getTime() + cal.config.minutes * 60_000 > a));
  return { success: true, date, appointment_minutes: cal.config.minutes, free_times: free.slice(0, 10).map(label) };
}

export async function bookAppointment(accountId: string, args: { date?: string; time?: string; name?: string; phone?: string; notes?: string }) {
  const date = resolveDate(args.date ?? '');
  const time = String(args.time ?? '').match(/^(\d{1,2}):(\d{2})$/);
  if (!date || !time) return { success: false, error: 'Give the date (YYYY-MM-DD) and the time (HH:MM) the customer chose.' };
  if (!args.name?.trim()) return { success: false, error: 'Ask for the customer’s name first.' };
  const cal = await calendarFor(accountId);
  if (!cal) return { success: false, error: 'No calendar is connected.' };
  const start = sast(date, `${pad(Number(time[1]))}:${time[2]}`);
  const end = new Date(start.getTime() + cal.config.minutes * 60_000);
  // the slot must be one we'd offer, and still free
  if (!slotsFor(date, cal.config).some((s) => s.getTime() === start.getTime()) || start.getTime() < Date.now()) return { success: false, error: 'That time isn’t bookable. Check availability again.' };
  const busy = await busyTimes(cal.token, cal.config.calendarId, start, end);
  if (busy.length) return { success: false, error: 'That time was just taken. Offer another free time.' };
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal.config.calendarId)}/events`, {
    method: 'POST', headers: { Authorization: `Bearer ${cal.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      summary: `${args.name.trim()} (booked by VoiceHub)`,
      description: [args.phone && `Phone: ${args.phone}`, args.notes && `Notes: ${args.notes}`].filter(Boolean).join('\n'),
      start: { dateTime: start.toISOString(), timeZone: 'Africa/Johannesburg' },
      end: { dateTime: end.toISOString(), timeZone: 'Africa/Johannesburg' },
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Google event insert failed: ${res.status}`);
  return { success: true, booked: `${date} at ${label(start)}`, minutes: cal.config.minutes, message: 'Booked. Confirm the day and time with the customer.' };
}
