const tones = ['#1d785e', '#eba36d', '#96b6ca'];

export function ChannelMix({ channels }: { channels: { label: string; total: number }[] }) {
  const total = channels.reduce((sum, channel) => sum + channel.total, 0);
  let offset = 0;
  const segments = channels.map((channel, index) => {
    const start = offset;
    offset += total ? (channel.total / total) * 100 : 0;
    return `${tones[index]} ${start}% ${offset}%`;
  });
  return (
    <section className="vh-surface vh-mix">
      <h2>Channel mix</h2>
      <div className="vh-ring" style={{ background: total ? `conic-gradient(${segments.join(',')})` : '#e8eee9' }} aria-hidden>
        <div><strong>{total}</strong><span>interactions</span></div>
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
          {row.map((total, c) => <td key={hours[c]} style={{ background: total ? `color-mix(in srgb, #25886c ${Math.round(20 + 65 * total / peak)}%, #edf2ed)` : '#edf2ed' }} title={`${days[r]} ${String(hours[c]).padStart(2, '0')}:00 · ${total} interactions`}>
            <span className={total / peak > .75 ? 'text-white' : 'text-ink-soft'}>{total || '·'}</span>
          </td>)}
        </tr>)}</tbody>
      </table>
      <div className="flex items-center justify-end gap-2 text-[11px] text-ink-muted">Quiet <span aria-hidden className="vh-heat-key" /> Busy</div>
    </section>
  );
}
