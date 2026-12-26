/**
 * Where a piece of work most likely is right now, from the readings a page has taken of it. A
 * reading is what one fetch returned: how much was done out of how much, and when. Between readings
 * the estimate carries the newest one forward at the recent rate, so a bar glides instead of
 * jumping, but only as far as the next reading is due; past that it waits for one.
 *
 * @typedef {{ atMs: number; done: number; total: number }} ProgressReading
 */

const PROGRESS_ESTIMATE_CONFIGS = {
  /** Readings older than this fall off, keeping at least `READINGS_MIN` and at most `READINGS_MAX`. */
  KEEP_WINDOW_MS: 5 * 60_000,
  READINGS_MIN: 3,
  READINGS_MAX: 30,
  /** A step between readings counts half as much for every this much older than the newest. */
  HALF_LIFE_MS: 20_000,
  /** Below this much time between the kept moves, the rate since the start stands in. */
  MIN_SPAN_MS: 30_000,
  /** No time left before this share is done and this long has passed: the rate is still settling. */
  MIN_PERCENT: 3,
  MIN_ELAPSED_MS: 15_000,
  /** How far past the newest move the estimate glides, in reading intervals. */
  GLIDE_INTERVALS: 1.5,
  /** A shown time left keeps counting down until a new estimate differs from it by this share. */
  REANCHOR_RATIO: 0.1
};

/**
 * The readings with one more: those older than five minutes fall off, keeping at least three so a
 * page that reads rarely still has a rate, and at most thirty.
 *
 * @param {ProgressReading[]} readings
 * @param {ProgressReading} reading
 * @returns {ProgressReading[]}
 */
export function addProgressReading(readings, reading) {
  const kept = readings.filter((existing) => existing.atMs < reading.atMs);

  kept.push(reading);

  const { KEEP_WINDOW_MS, READINGS_MIN, READINGS_MAX } = PROGRESS_ESTIMATE_CONFIGS;

  while (
    kept.length > READINGS_MAX ||
    (kept.length > READINGS_MIN && reading.atMs - kept[0].atMs > KEEP_WINDOW_MS)
  ) {
    kept.shift();
  }

  return kept;
}

/**
 * @param {{
 *   readings: ProgressReading[];
 *   startedAtMs: number | null;
 *   nowMs: number;
 *   readEveryMs: number;
 * }} options
 *   `readEveryMs` is how often the caller reads when nothing tells it to sooner; the estimate glides
 *   at most one and a half of those past the newest move.
 * @returns {{ done: number; total: number; percent: number; remainingMs: number | null }}
 */
export function estimateProgress({ readings, startedAtMs, nowMs, readEveryMs }) {
  const last = readings[readings.length - 1];

  if (!last) return { done: 0, total: 0, percent: 0, remainingMs: null };

  const { rate, moved, usual_gap_ms } = estimateRate(readings, startedAtMs);
  const glide_ms = Math.max(
    0,
    Math.min(
      nowMs - moved.atMs,
      PROGRESS_ESTIMATE_CONFIGS.GLIDE_INTERVALS * Math.max(readEveryMs, usual_gap_ms)
    )
  );

  const done = rate === null ? last.done : Math.min(last.total, moved.done + rate * glide_ms);
  const percent = last.total > 0 ? (done / last.total) * 100 : 0;
  const elapsed_ms = startedAtMs === null ? 0 : nowMs - startedAtMs;

  let remainingMs = null;

  if (
    rate !== null &&
    rate > 0 &&
    percent >= PROGRESS_ESTIMATE_CONFIGS.MIN_PERCENT &&
    elapsed_ms >= PROGRESS_ESTIMATE_CONFIGS.MIN_ELAPSED_MS
  ) {
    remainingMs = (last.total - done) / rate;
  }

  return { done, total: last.total, percent, remainingMs };
}

/**
 * The rate over the kept readings where the count moved, each step between two of them weighted by
 * how recent it is, so the newest count most and the oldest fade out. Work often saves its count in
 * chunks (a reader saving once a minute), so a reading that shows no change is no news until the
 * quiet lasts twice the usual gap between moves; then it counts as a stretch of no progress. Steps
 * start at the first move: a step from nothing to the first save would understate the rate. Until
 * the steps span `MIN_SPAN_MS`, the rate since the start stands in.
 *
 * @param {ProgressReading[]} readings
 * @param {number | null} started_at_ms
 * @returns {{ rate: number | null; moved: ProgressReading; usual_gap_ms: number }} The rate in
 *   units per millisecond, the newest reading where the count moved, and the usual time between
 *   moves.
 */
function estimateRate(readings, started_at_ms) {
  const last = readings[readings.length - 1];
  /** @type {ProgressReading[]} */
  const moves = [];

  // The first kept reading is no move: when its count first showed fell off with the older ones.
  readings.forEach((reading, index) => {
    if (index > 0 && reading.done > 0 && reading.done !== readings[index - 1].done) {
      moves.push(reading);
    }
  });

  const moved = moves[moves.length - 1] ?? last;
  const half_life_ms = PROGRESS_ESTIMATE_CONFIGS.HALF_LIFE_MS;

  let weighted_done = 0;
  let weighted_ms = 0;
  let span_ms = 0;

  for (let index = moves.length - 1; index > 0; index--) {
    const to = moves[index];
    const from = moves[index - 1];
    const step_ms = to.atMs - from.atMs;
    const weight = 0.5 ** ((last.atMs - (from.atMs + to.atMs) / 2) / half_life_ms);

    weighted_done += weight * (to.done - from.done);
    weighted_ms += weight * step_ms;
    span_ms += step_ms;
  }

  const usual_gap_ms = moves.length > 1 ? span_ms / (moves.length - 1) : 0;
  const quiet_ms = last.atMs - moved.atMs;

  if (moves.length > 1 && quiet_ms > 2 * usual_gap_ms) {
    weighted_ms += 0.5 ** (quiet_ms / 2 / half_life_ms) * quiet_ms;
    span_ms += quiet_ms;
  }

  if (span_ms >= PROGRESS_ESTIMATE_CONFIGS.MIN_SPAN_MS && weighted_ms > 0) {
    return { rate: weighted_done / weighted_ms, moved, usual_gap_ms };
  }

  if (started_at_ms === null || last.atMs <= started_at_ms) {
    return { rate: null, moved: last, usual_gap_ms };
  }

  return { rate: last.done / (last.atMs - started_at_ms), moved: last, usual_gap_ms };
}

/**
 * The time left to show: the one shown before, counted down, until a fresh estimate disagrees with
 * it by more than a tenth. Keeps the text from twitching at every reading.
 *
 * @param {{
 *   shownMs: number | null;
 *   shownAtMs: number;
 *   freshMs: number | null;
 *   nowMs: number;
 * }} options
 * @returns {number | null}
 */
export function settleTimeLeft({ shownMs, shownAtMs, freshMs, nowMs }) {
  if (shownMs === null || freshMs === null) return freshMs;

  const counted_ms = Math.max(0, shownMs - (nowMs - shownAtMs));
  const drift_ms = Math.abs(freshMs - counted_ms);

  return drift_ms > PROGRESS_ESTIMATE_CONFIGS.REANCHOR_RATIO * freshMs ? freshMs : counted_ms;
}

/**
 * "About 4 min left", "About 1 hr 5 min left", "Less than a minute left", or "Estimating time left"
 * while there is no estimate yet.
 *
 * @param {number | null} remainingMs
 * @returns {string}
 */
export function formatTimeLeft(remainingMs) {
  if (remainingMs === null) return "Estimating time left";
  if (remainingMs < 60_000) return "Less than a minute left";

  const minutes = Math.round(remainingMs / 60_000);

  if (minutes < 60) return `About ${minutes} min left`;

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  return rest > 0 ? `About ${hours} hr ${rest} min left` : `About ${hours} hr left`;
}
