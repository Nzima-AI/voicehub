const fs = require('fs');
const path = require('path');
const logger = require('./logger');
const metrics = require('./metrics');

/**
 * Closes (partially) the "control-plane retry isn't durable" gap: events
 * that fail every retry in controlPlaneClient.js land here instead of
 * just a log line. Written to DATA_DIR/dead-letter.jsonl (one JSON object
 * per line) so a restart doesn't lose them outright — PROVIDED a
 * persistent disk is actually mounted at DATA_DIR (see README). Without one, this still works within a single
 * process's lifetime (retries on the periodic sweep, survives nothing
 * else) — degraded but not broken; it never throws if the directory isn't
 * writable, it just logs and drops, same as before this existed.
 */
const DATA_DIR = process.env.DATA_DIR || './data';
const QUEUE_FILE = path.join(DATA_DIR, 'dead-letter.jsonl');

function ensureDataDir() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    return true;
  } catch (err) {
    logger.warn({ err, DATA_DIR }, 'Could not create dead-letter queue directory — entries will be logged only, not persisted');
    return false;
  }
}

function appendDeadLetter(event, lastError) {
  if (!ensureDataDir()) return;
  const entry = JSON.stringify({ event, lastError: String(lastError), queuedAt: new Date().toISOString() });
  try {
    fs.appendFileSync(QUEUE_FILE, entry + '\n');
    metrics.incCounter('voicehub_dead_letter_queued_total');
  } catch (err) {
    logger.error({ err }, 'Failed to write to dead-letter queue file — this entry is lost');
  }
}

/**
 * Reads every queued entry, retries each once against the control plane,
 * and rewrites the file with only the ones that still failed. Called on
 * startup and on a periodic interval (see index.js) so entries queued
 * while the control plane was down get flushed once it recovers, without
 * needing a restart.
 */
async function sweep(postCallEventFn) {
  if (!fs.existsSync(QUEUE_FILE)) return { attempted: 0, succeeded: 0 };

  const lines = fs.readFileSync(QUEUE_FILE, 'utf8').split('\n').filter(Boolean);
  if (lines.length === 0) return { attempted: 0, succeeded: 0 };

  logger.info({ count: lines.length }, 'Sweeping dead-letter queue');
  const stillFailing = [];
  let succeeded = 0;

  for (const line of lines) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; } // corrupt line — drop it, nothing recoverable

    try {
      await postCallEventFn(entry.event);
      succeeded++;
    } catch {
      stillFailing.push(line);
    }
  }

  fs.writeFileSync(QUEUE_FILE, stillFailing.length ? stillFailing.join('\n') + '\n' : '');
  if (succeeded) metrics.incCounter('voicehub_dead_letter_replayed_total', {}, succeeded);
  logger.info({ succeeded, stillFailing: stillFailing.length }, 'Dead-letter sweep complete');
  return { attempted: lines.length, succeeded };
}

module.exports = { appendDeadLetter, sweep };
