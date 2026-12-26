/** @typedef {{ warm_up_ms: number; cool_down_ms: number }} ShortcutHintTiming */

/** @type {Readonly<ShortcutHintTiming>} */
export const SHORTCUT_HINT_TIMING = Object.freeze({ warm_up_ms: 600, cool_down_ms: 400 });

/**
 * Whether shortcut hints are warm. The first hint waits `warm_up_ms` on its control; from the
 * moment one shows, hints are warm and show at once, until the pointer has been off every control
 * for `cool_down_ms`. Times are the caller's clock in milliseconds.
 *
 * @param {ShortcutHintTiming} [timing]
 */
export function createShortcutHintWarmth(timing = SHORTCUT_HINT_TIMING) {
  // Hints are warm before this instant; Infinity while one shows.
  let warm_until_ms = 0;

  return {
    /**
     * How long a hint waits once the pointer rests on its control.
     *
     * @param {number} now_ms
     */
    resolveDelayMs(now_ms) {
      return now_ms < warm_until_ms ? 0 : timing.warm_up_ms;
    },

    markShown() {
      warm_until_ms = Infinity;
    },

    /**
     * The pointer left a control, or the control went away from under it; a sweep that never showed
     * a hint leaves them cold.
     *
     * @param {number} now_ms
     */
    markLeft(now_ms) {
      if (warm_until_ms === Infinity) warm_until_ms = now_ms + timing.cool_down_ms;
    }
  };
}
