import { onDestroy } from "svelte";

/**
 * Creates a reactive polling ticker. Must be called during component initialization (top-level
 * script). The intervalMs is fixed at creation time and does not react to changes.
 *
 * @param {{
 *   shouldPoll?: () => boolean;
 *   intervalMs?: number;
 * }} [options]
 * @returns {{ readonly tick: number }}
 */
export function createPollingTicker(options = {}) {
  const { shouldPoll = () => true, intervalMs = 60_000 } = options;

  let tick = $state(Date.now());

  const id = setInterval(() => {
    if (shouldPoll()) tick = Date.now();
  }, intervalMs);

  onDestroy(() => clearInterval(id));

  return {
    get tick() {
      return tick;
    }
  };
}
