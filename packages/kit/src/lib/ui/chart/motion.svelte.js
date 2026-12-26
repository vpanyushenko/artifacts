import { untrack } from "svelte";
import { prefersReducedMotion, Spring } from "svelte/motion";

/**
 * @param {() => import("./chart.d.ts").ChartMotion} mode
 * @returns {boolean}
 */
export function motionEnabled(mode) {
  return mode() !== "off" && !prefersReducedMotion.current;
}

/**
 * Use the smallest changing field so mixed-unit targets keep subpixel precision without spending
 * extra frames settling huge counters to a thousandth of a unit.
 *
 * @param {unknown} previous
 * @param {unknown} next
 * @returns {number}
 */
function smallestChange(previous, next) {
  if (typeof previous === "number" && typeof next === "number") {
    const difference = Math.abs(next - previous);

    return difference > 0 && Number.isFinite(difference) ? difference : Infinity;
  }

  if (!previous || !next || typeof previous !== "object" || typeof next !== "object")
    return Infinity;

  let smallest = Infinity;

  for (const key of Object.keys(next)) {
    smallest = Math.min(
      smallest,
      smallestChange(
        /** @type {Record<string, unknown>} */ (previous)[key],
        /** @type {Record<string, unknown>} */ (next)[key]
      )
    );
  }

  return smallest;
}

/** @param {unknown} value @returns {number} */
function largestMagnitude(value) {
  if (typeof value === "number") return Number.isFinite(value) ? Math.abs(value) : 0;
  if (!value || typeof value !== "object") return 0;

  let largest = 0;

  for (const child of Object.values(value)) largest = Math.max(largest, largestMagnitude(child));
  return largest;
}

/**
 * Chart springs start at the first reading and share the system's reduced-motion preference.
 * Callers can reset on a new dataset so unrelated readings never animate through one another.
 *
 * @template T
 * @param {() => T} target
 * @param {() => import("./chart.d.ts").ChartMotion} mode
 * @param {{ stiffness?: number; damping?: number; reset?: () => unknown }} [options]
 */
export function createChartSpring(target, mode, options = {}) {
  const destination = $derived.by(target);
  const spring = new Spring(
    untrack(() => destination),
    {
      stiffness: options.stiffness ?? 0.16,
      damping: options.damping ?? 0.78,
      precision: 0.001
    }
  );

  let previous_target = untrack(() => destination);
  let initialized = false;
  let settled = true;
  let revision = 0;
  let last_reset = untrack(() => options.reset?.());

  $effect(() => {
    const next = destination;
    const enabled = motionEnabled(mode);
    const reset = options.reset?.();
    const difference = smallestChange(previous_target, next);
    // Stay above floating-point spacing: absolute timestamps and tiny values can share a spring.
    const floor = Math.max(Number.EPSILON, largestMagnitude(next) * Number.EPSILON * 32);
    const precision = untrack(() => spring.precision);
    const relative = Number.isFinite(difference) ? difference * 1e-6 : precision;

    spring.precision = Math.max(floor, settled ? relative : Math.min(precision, relative));
    previous_target = next;

    const instant = !enabled || !initialized || reset !== last_reset;
    const version = ++revision;

    settled = instant;
    void spring.set(next, { instant }).then(
      () => {
        if (version === revision) settled = true;
      },
      () => {} // Svelte rejects the previous target when a new one supersedes it.
    );

    initialized = true;
    last_reset = reset;
  });

  return {
    get current() {
      return motionEnabled(mode) ? spring.current : destination;
    }
  };
}
