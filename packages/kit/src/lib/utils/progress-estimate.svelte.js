import { onDestroy, untrack } from "svelte";
import {
  addProgressReading,
  estimateProgress,
  formatTimeLeft,
  settleTimeLeft
} from "./progress-estimate.js";

/**
 * A live estimate of a piece of work from the readings a page takes of it. Create it during
 * component initialization and hand it every reading with `record`; each second it moves `percent`
 * on at the recent rate, never back, and counts `timeLeft` down. A new `startedAt` is a new run and
 * starts the estimate over.
 *
 * @param {{ readEveryMs?: number }} [options] How often the caller reads when nothing tells it to
 *   sooner, which bounds how far the estimate glides past the newest reading.
 * @returns {{
 *   record: (reading: { done: number; total: number; startedAt: Date | string | null }) => void;
 *   readonly percent: number;
 *   readonly remainingMs: number | null;
 *   readonly timeLeft: string;
 * }}
 */
export function createProgressEstimate(options = {}) {
  const { readEveryMs = 30_000 } = options;

  /** @type {import("./progress-estimate.js").ProgressReading[]} */
  let readings = [];
  /** @type {number | null} */
  let started_at_ms = null;
  let percent = $state(0);
  /** @type {number | null} */
  let remaining_ms = $state(null);
  let remaining_at_ms = 0;

  /** @param {number} now_ms */
  function update(now_ms) {
    if (readings.length === 0) return;

    const estimate = estimateProgress({
      readings,
      startedAtMs: started_at_ms,
      nowMs: now_ms,
      readEveryMs
    });

    percent = Math.max(percent, estimate.percent);
    remaining_ms = settleTimeLeft({
      shownMs: remaining_ms,
      shownAtMs: remaining_at_ms,
      freshMs: estimate.remainingMs,
      nowMs: now_ms
    });

    remaining_at_ms = now_ms;
  }

  const timer = setInterval(() => update(Date.now()), 1000);

  onDestroy(() => clearInterval(timer));

  return {
    record({ done, total, startedAt }) {
      // Callers record from an $effect on the row they read; the estimate's own state must not
      // become a dependency of that effect, or each write would run it again.
      untrack(() => {
        const reading_started_ms = startedAt ? new Date(startedAt).getTime() : null;

        if (reading_started_ms !== started_at_ms) {
          readings = [];
          percent = 0;
          remaining_ms = null;
          started_at_ms = reading_started_ms;
        }

        const now_ms = Date.now();

        readings = addProgressReading(readings, { atMs: now_ms, done, total });
        update(now_ms);
      });
    },
    get percent() {
      return percent;
    },
    get remainingMs() {
      return remaining_ms;
    },
    get timeLeft() {
      return formatTimeLeft(remaining_ms);
    }
  };
}
