// Brand teal for voice, its orange for WhatsApp, a quiet slate for web chat.
const tones = ['#0b3b3c', '#f2924a', '#a7bcb8'];

export function ChannelMix({ channels }: { channels: { label: string; total: number }[] }) {
  const total = channels.reduce((sum, channel) => sum + channel.total, 0);
  return (
    <section className="vh-surface vh-mix">
      <div className="flex items-baseline justify-between gap-3">
        <h2>Channel mix</h2><span className="text-xs text-ink-muted">{total} interactions</span>
      </div>
      <div className="vh-distribution" aria-hidden>
        {channels.map((channel, index) => channel.total > 0 && (
          <span key={channel.label} style={{ flexGrow: channel.total, background: tones[index] }} />
        ))}
      </div>
      <dl className="divide-y divide-line">
        {channels.map((channel, index) => <div key={channel.label} className="flex justify-between gap-3 py-2.5 text-sm">
          <dt><i className="vh-dot" style={{ background: tones[index] }} />{channel.label}</dt>
          <dd className="tabular-nums">{channel.total} <span className="ml-1 text-xs text-ink-muted">{total ? Math.round(channel.total / total * 100) : 0}%</span></dd>
        </div>)}
      </dl>
    </section>
  );
}

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hours = [0, 3, 6, 9, 12, 15, 18, 21];
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Johannesburg', weekday: 'short', hour: '2-digit', hourCycle: 'h23' });

export function ActivityHeatmap({ dates }: { dates: Date[] }) {
  const grid = days.map(() => hours.map(() => 0));
  for (const date of dates) {
    const parts = clock.formatToParts(date);
    const row = days.indexOf(parts.find((part) => part.type === 'weekday')?.value ?? '');
    const hour = Number(parts.find((part) => part.type === 'hour')?.value);
    if (row >= 0 && Number.isFinite(hour)) grid[row][Math.floor(hour / 3)]++;
  }
  const peak = Math.max(1, ...grid.flat());
  return (
    <section className="vh-surface p-5 sm:p-6" data-tour="heatmap">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2>Demand by hour</h2><span className="text-xs text-ink-muted">South African time</span>
      </div>
      <table className="vh-heatmap" aria-label="Interactions by weekday and three-hour block">
        <thead><tr><td />{hours.map((hour) => <th scope="col" key={hour}>{String(hour).padStart(2, '0')}</th>)}</tr></thead>
        <tbody>{grid.map((row, r) => <tr key={days[r]}><th scope="row">{days[r]}</th>
          {row.map((total, c) => <td key={hours[c]} style={{ background: total ? `color-mix(in srgb, #155e5f ${Math.round(14 + 80 * total / peak)}%, #eef4f2)` : '#f2f6f4' }} title={`${days[r]} ${String(hours[c]).padStart(2, '0')}:00 · ${total} interactions`}>
            <span className={total / peak > .45 ? 'text-white' : 'text-ink-soft'}>{total || '·'}</span>
          </td>)}
        </tr>)}</tbody>
      </table>
      <div className="flex items-center justify-end gap-2 text-[11px] text-ink-muted">Quiet <span aria-hidden className="vh-heat-key" /> Busy</div>
    </section>
  );
}
