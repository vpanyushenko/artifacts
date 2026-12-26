/** @type {Set<symbol>} */
const ACTIVE_LOCKS = new Set();
/** @type {string | null} */
let previous_overflow = null;

/**
 * Prevents body scrolling until this caller releases its lock.
 *
 * Each acquisition owns an independent token so overlapping overlays cannot unlock one another. The
 * first lock preserves the body's existing inline overflow value, and the final release restores it
 * exactly.
 *
 * @returns {() => void}
 */
export function acquireBodyScrollLock() {
  if (typeof document === "undefined") return () => {};

  const token = Symbol("body-scroll-lock");

  if (ACTIVE_LOCKS.size === 0) {
    previous_overflow = document.body.style.overflow;
  }

  ACTIVE_LOCKS.add(token);
  document.body.style.overflow = "hidden";

  let is_released = false;

  return function releaseBodyScrollLock() {
    if (is_released) return;

    is_released = true;
    ACTIVE_LOCKS.delete(token);

    if (ACTIVE_LOCKS.size === 0) {
      document.body.style.overflow = previous_overflow ?? "";
      previous_overflow = null;
    }
  };
}
