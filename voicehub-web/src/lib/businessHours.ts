/**
 * Opening hours in South African time: open days (ISO weekdays, 1 = Monday),
 * opening and closing times, and workspace holidays ("YYYY-MM-DD").
 */
export interface HoursConfig {
  businessHoursEnabled: boolean;
  businessHoursStart: string;
  businessHoursEnd: string;
  businessDays: string;
}

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function partsInJhb(date: Date) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Johannesburg', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  const iso = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1;
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour === '24' ? '00' : p.hour}:${p.minute}`, weekday: iso };
}

const openDays = (cfg: HoursConfig) => new Set(cfg.businessDays.split(',').map((d) => Number(d.trim())).filter((d) => d >= 1 && d <= 7));

/** True when the business is open now (or hours aren't set, which means always open). */
export function isOpenNow(cfg: HoursConfig, holidays: string[] = [], now = new Date()) {
  if (!cfg.businessHoursEnabled) return true;
  const t = partsInJhb(now);
  if (holidays.includes(t.date) || !openDays(cfg).has(t.weekday)) return false;
  return t.time >= cfg.businessHoursStart && t.time < cfg.businessHoursEnd;
}

/** "tomorrow at 08:00", "Monday at 08:00": the next time the business opens, within two weeks. */
export function nextOpening(cfg: HoursConfig, holidays: string[] = [], now = new Date()): string | null {
  if (!cfg.businessHoursEnabled) return null;
  const today = partsInJhb(now);
  for (let i = 0; i < 14; i++) {
    const day = new Date(now.getTime() + i * 86_400_000);
    const p = partsInJhb(day);
    if (holidays.includes(p.date) || !openDays(cfg).has(p.weekday)) continue;
    if (i === 0 && today.time >= cfg.businessHoursStart) continue;
    const when = i === 0 ? 'today' : i === 1 ? 'tomorrow' : DAY_NAMES[p.weekday - 1];
    return `${when} at ${cfg.businessHoursStart}`;
  }
  return null;
}

export function afterHoursHandoffReply(cfg: HoursConfig, holidays: string[] = []) {
  const next = nextOpening(cfg, holidays);
  return `Our team is offline right now${next ? ` and back ${next}` : ''}. I’ve passed your message on, and someone will reply here as soon as they’re in.`;
}

/** South Africa's public holidays for a year, including a Sunday holiday's Monday off. */
export function southAfricanHolidays(year: number): { date: string; name: string }[] {
  // Gregorian Easter (Meeus/Jones/Butcher)
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const easter = new Date(Date.UTC(year, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1));
  const shift = (days: number) => new Date(easter.getTime() + days * 86_400_000);
  const fixed: [number, number, string][] = [
    [1, 1, 'New Year’s Day'], [3, 21, 'Human Rights Day'], [4, 27, 'Freedom Day'], [5, 1, 'Workers’ Day'],
    [6, 16, 'Youth Day'], [8, 9, 'National Women’s Day'], [9, 24, 'Heritage Day'], [12, 16, 'Day of Reconciliation'],
    [12, 25, 'Christmas Day'], [12, 26, 'Day of Goodwill'],
  ];
  const days = [
    ...fixed.map(([mo, da, name]) => ({ d: new Date(Date.UTC(year, mo - 1, da)), name })),
    { d: shift(-2), name: 'Good Friday' }, { d: shift(1), name: 'Family Day' },
  ];
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const out = days.map(({ d, name }) => ({ date: iso(d), name }));
  for (const { d, name } of days) if (d.getUTCDay() === 0) out.push({ date: iso(new Date(d.getTime() + 86_400_000)), name: `${name} (observed)` });
  return out.sort((x, y) => x.date.localeCompare(y.date));
}
