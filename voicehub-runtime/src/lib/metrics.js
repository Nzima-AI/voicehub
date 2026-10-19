/**
 * Minimal Prometheus-text-format metrics, no external dependency. Served
 * at GET /metrics (see index.js).
 */
const counters = new Map();
const gauges = new Map();

function incCounter(name, labels = {}, by = 1) {
  const key = serializeKey(name, labels);
  counters.set(key, (counters.get(key) ?? 0) + by);
}

function setGauge(name, labels = {}, value) {
  const key = serializeKey(name, labels);
  gauges.set(key, value);
}

function incGauge(name, labels = {}, by = 1) {
  const key = serializeKey(name, labels);
  gauges.set(key, (gauges.get(key) ?? 0) + by);
}

function serializeKey(name, labels) {
  const labelStr = Object.entries(labels)
    .map(([k, v]) => `${k}="${String(v).replace(/"/g, '\\"')}"`)
    .join(',');
  return `${name}{${labelStr}}`;
}

/** Renders everything collected so far in Prometheus text exposition format. */
function render() {
  const lines = [];
  for (const [key, value] of counters) lines.push(`${key} ${value}`);
  for (const [key, value] of gauges) lines.push(`${key} ${value}`);
  return lines.join('\n') + '\n';
}

module.exports = { incCounter, setGauge, incGauge, render };
