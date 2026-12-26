// A phone drawer's header pulls its sheet down; let go, the pull closes it or springs back.

/** Faster than this as it lets go, a pull is a flick. */
export const FLICK_PX_PER_MS = 0.5;

/** Held still longer than this before letting go, a pull is no flick. */
export const FLICK_REST_MS = 100;

/**
 * Whether a pull let go closes the sheet: past a quarter of its height, or flicked down.
 *
 * @param {{ distance: number; sheet_height: number; speed: number; rest_ms: number }} pull How far
 *   down it was pulled and the sheet's height, in px; its speed over its last move, in px per ms;
 *   and how long it was held still before letting go.
 */
export function isPullClosing({ distance, sheet_height, speed, rest_ms }) {
  if (distance > sheet_height / 4) return true;

  return distance > 0 && rest_ms < FLICK_REST_MS && speed >= FLICK_PX_PER_MS;
}
