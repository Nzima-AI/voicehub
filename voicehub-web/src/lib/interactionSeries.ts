const DAY = 86_400_000;
const SA_OFFSET = 2 * 3_600_000;
const timeZone = 'Africa/Johannesburg';
const dayKey = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone });
const dayLabel = new Intl.DateTimeFormat('en-ZA', { day: 'numeric', month: 'short', timeZone });

export function rangeStart(now: Date, days: number) {
  const midnight = Math.floor((now.getTime() + SA_OFFSET) / DAY) * DAY - SA_OFFSET;
  return new Date(midnight - (days - 1) * DAY);
}

export function interactionSeries(start: Date, days: number, calls: Date[], chats: Date[]) {
  const daily = new Map<string, { calls: number; chats: number }>();
  for (const [kind, records] of [['calls', calls], ['chats', chats]] as const) {
    for (const record of records) {
      const key = dayKey.format(record);
      const counts = daily.get(key) ?? { calls: 0, chats: 0 };
      counts[kind]++;
      daily.set(key, counts);
    }
  }
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(start.getTime() + i * DAY);
    return { label: dayLabel.format(date), ...(daily.get(dayKey.format(date)) ?? { calls: 0, chats: 0 }) };
  });
}
