import { scaleLinear } from "d3-scale";

/** Y-axis domain resolution: a declared bound is returned exactly, never widened by rounding. */

/** @typedef {"auto" | "fixed" | "symmetric" | "tight"} YAxisMode */

/** @type {Record<YAxisMode, YAxisMode>} */
export const Y_AXIS_MODES = {
  auto: "auto",
  fixed: "fixed",
  symmetric: "symmetric",
  tight: "tight"
};

/** Domain used when nothing measurable has been registered yet. */
const EMPTY_DOMAIN = [0, 1];

/**
 * @param {[number, number] | null} extent
 * @returns {[number, number]}
 */
function normalizeExtent(extent) {
  if (!extent) return [EMPTY_DOMAIN[0], EMPTY_DOMAIN[1]];

  const [lo, hi] = extent;

  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [EMPTY_DOMAIN[0], EMPTY_DOMAIN[1]];

  // A single distinct value has no extent to scale against. Widening to include zero gives the mark
  // somewhere to sit; a zero-height domain would divide by zero in the scale.
  if (lo === hi) return lo === 0 ? [0, 1] : [Math.min(0, lo), Math.max(0, hi)];

  return [lo, hi];
}

/**
 * @param {number | null | undefined} value
 * @returns {value is number}
 */
function isBound(value) {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Round only the sides flagged in `nice`.
 *
 * `.nice()` always rounds BOTH ends, so a declared bound has to be written back afterwards. Nicing
 * only ever widens a domain, so restoring one side can never invert the pair.
 *
 * @param {[number, number]} domain
 * @param {[boolean, boolean]} nice
 * @param {number} ticks
 * @returns {[number, number]}
 */
function niceSides(domain, nice, ticks) {
  if (!nice[0] && !nice[1]) return domain;

  const [lo, hi] = domain;
  const rounded = scaleLinear().domain([lo, hi]).nice(ticks).domain();

  return [nice[0] ? rounded[0] : lo, nice[1] ? rounded[1] : hi];
}

/**
 * Guarantee `lo < hi`. A half-bound may sit outside the data (`min: 100` over values of 10-20 is a
 * caller pinning a floor), and a descending domain renders every mark upside down. The DECLARED
 * side survives; the open side moves.
 *
 * @param {[number, number]} bounds
 * @param {boolean} has_min
 * @param {boolean} has_max
 * @returns {[number, number]}
 */
function ensureAscending([lo, hi], has_min, has_max) {
  if (hi > lo) return [lo, hi];

  /** @param {number} value */
  const span = (value) => Math.max(1, Math.abs(value) * 0.1);

  if (has_min && !has_max) return [lo, lo + span(lo)];
  if (has_max && !has_min) return [hi - span(hi), hi];

  // Both declared and not ascending. Ordering them is the only reading that renders, and an equal
  // pair still has to be widened: `min: 5, max: 5` is a zero-height domain that puts every mark on
  // the scale midpoint.
  const low = Math.min(lo, hi);
  const high = Math.max(lo, hi);

  return high > low ? [low, high] : [low, low + span(low)];
}

/**
 * Resolve the final y domain for a mode. Rounding is per mode, not a pass over the result:
 * `.nice()` overshoots a mirrored pair and widens a tight domain back to the zero it opted out of.
 *
 * @param {{
 *   mode?: YAxisMode;
 *   min?: number | null;
 *   max?: number | null;
 *   extent: [number, number] | null;
 *   ticks?: number;
 * }} opts
 * @returns {[number, number]}
 */
export function resolveYDomain({ mode = Y_AXIS_MODES.auto, min, max, extent, ticks = 4 }) {
  const [data_min, data_max] = normalizeExtent(extent);

  switch (mode) {
    case Y_AXIS_MODES.fixed: {
      // Either bound alone is valid: "floor at 0, ceiling follows the data". Only the open side is
      // rounded.
      const has_min = isBound(min);
      const has_max = isBound(max);
      const bounds = ensureAscending(
        [has_min ? min : Math.min(0, data_min), has_max ? max : Math.max(0, data_max)],
        has_min,
        has_max
      );

      return niceSides(bounds, [!has_min, !has_max], ticks);
    }

    case Y_AXIS_MODES.symmetric: {
      // The MAGNITUDE is rounded and then mirrored, never the other way round: nicing [-116, 116]
      // lands on ±200, while rounding 116 alone gives ±120, and mirroring last keeps the halves
      // exactly equal.
      const magnitude = Math.max(Math.abs(data_min), Math.abs(data_max)) || 1;
      const rounded = niceSides([0, magnitude], [false, true], ticks)[1];

      return [-rounded, rounded];
    }

    case Y_AXIS_MODES.tight: {
      // A flat series widens around its own VALUE. The shared normalisation widens to zero, which
      // hands tight mode back the anchored axis it exists to escape.
      if (extent && Number.isFinite(extent[0]) && extent[0] === extent[1]) {
        const pad = Math.max(1, Math.abs(extent[0]) * 0.1);

        return [extent[0] - pad, extent[0] + pad];
      }

      // Deliberately NOT rounded. `.nice()` widens outward, so a series sitting at 13-116 would be
      // rounded back to [0, 120] — the exact zero-anchored axis this mode exists to escape, and
      // indistinguishable from `auto`. Ending on unround numbers is the trade tight is making.
      return [data_min, data_max];
    }

    default:
      // Anchored at zero and expanded to the data in BOTH directions. Expanding DOWNWARD is what
      // the shipped chart does not do.
      return niceSides([Math.min(0, data_min), Math.max(0, data_max)], [true, true], ticks);
  }
}

/** Vertical room one y label needs to stay readable. */
const MIN_Y_LABEL_SPACING_PX = 32;

/** Tick count the domain is rounded against when the caller states none. */
const DEFAULT_Y_TICKS = 4;

/**
 * Resolve the y domain together with the tick count it was rounded against. Without a stated
 * `ticks`, a plot `height` px tall lowers the count until its labels fit, and the domain is rounded
 * against that same count, so the top label stays on the domain's edge instead of the line running
 * past the last gridline. d3 treats a count as approximate and can return six labels for four, so
 * the fit counts the labels it actually returns. An unmeasured plot (`height` 0) is not fitted.
 *
 * @param {{
 *   mode?: YAxisMode;
 *   min?: number | null;
 *   max?: number | null;
 *   extent: [number, number] | null;
 *   ticks?: number;
 *   height: number;
 * }} opts
 * @returns {{ domain: [number, number]; ticks: number }}
 */
export function resolveYAxis({ mode, min, max, extent, ticks, height }) {
  if (ticks !== undefined || !height) {
    const count = ticks ?? DEFAULT_Y_TICKS;

    return { domain: resolveYDomain({ mode, min, max, extent, ticks: count }), ticks: count };
  }

  const max_labels = Math.max(2, Math.floor(height / MIN_Y_LABEL_SPACING_PX) + 1);

  for (let count = DEFAULT_Y_TICKS; count > 1; count--) {
    const domain = resolveYDomain({ mode, min, max, extent, ticks: count });

    if (scaleLinear().domain(domain).ticks(count).length <= max_labels) {
      return { domain, ticks: count };
    }
  }

  return { domain: resolveYDomain({ mode, min, max, extent, ticks: 1 }), ticks: 1 };
}

/**
 * Which edges hold values the domain cannot show.
 *
 * A locked axis means some data may fall outside it. Clipping without saying so turns a chart into
 * a quiet lie, so the plot draws an edge band wherever this reports an overflow, and the tooltip
 * keeps reporting the TRUE value rather than the clamped one.
 *
 * @param {[number, number]} domain
 * @param {[number, number] | null} extent
 * @returns {{ below: boolean; above: boolean }}
 */
export function findOverflow(domain, extent) {
  if (!extent) return { below: false, above: false };

  return { below: extent[0] < domain[0], above: extent[1] > domain[1] };
}

/**
 * The smallest step of 1, 2, 2.5 or 5 times a power of ten that is at least `value`.
 *
 * @param {number} value
 */
function niceStepAtLeast(value) {
  const power = 10 ** Math.floor(Math.log10(value));

  for (const multiple of [1, 2, 2.5, 5, 10]) {
    const step = multiple * power;

    if (step >= value * (1 - 1e-9)) return step;
  }

  return 10 * power;
}

/**
 * Resolve a right-hand y axis whose ticks land on the left axis' gridlines: the same number of
 * steps below and above zero, each step a round number covering the right data. A right axis with
 * its own tick set would hang labels between gridlines, and a second set of gridlines would make
 * two scales look like one. Falls back to its own rounding (labels only, no shared gridlines) when
 * the left domain does not contain zero or does not end on ticks, or when the right side needs room
 * below zero that the left side has no steps for.
 *
 * @param {{
 *   left: { domain: [number, number]; ticks: number };
 *   extent: [number, number] | null;
 *   mode?: YAxisMode;
 *   min?: number | null;
 *   max?: number | null;
 * }} opts
 * @returns {{ domain: [number, number]; ticks: number[]; is_aligned: boolean }}
 */
export function alignYAxis({ left, extent, mode = Y_AXIS_MODES.auto, min, max }) {
  function own() {
    const domain = resolveYDomain({ mode, min, max, extent, ticks: left.ticks });

    return { domain, ticks: scaleLinear().domain(domain).ticks(left.ticks), is_aligned: false };
  }

  if (mode !== Y_AXIS_MODES.auto) return own();

  const left_ticks = scaleLinear().domain(left.domain).ticks(left.ticks);

  if (left_ticks.length < 2) return own();

  const step = left_ticks[1] - left_ticks[0];
  const below = Math.round(-left.domain[0] / step);
  const above = Math.round(left.domain[1] / step);

  // Steps count out from zero, so a left domain that does not contain zero has none to share.
  if (below < 0 || above < 0) return own();

  const is_on_ticks =
    Math.abs(below * step + left.domain[0]) < step * 1e-6 &&
    Math.abs(above * step - left.domain[1]) < step * 1e-6;

  if (!is_on_ticks) return own();

  const [data_lo, data_hi] = normalizeExtent(extent);
  const lo = Math.min(0, data_lo);
  const hi = Math.max(0, data_hi);

  if ((hi > 0 && above === 0) || (lo < 0 && below === 0)) return own();

  const need = Math.max(above ? hi / above : 0, below ? -lo / below : 0) || 1;
  const right_step = niceStepAtLeast(need);
  const ticks = [];

  for (let index = -below; index <= above; index++) {
    ticks.push(Number((index * right_step).toPrecision(12)));
  }

  return { domain: [ticks[0], ticks[ticks.length - 1]], ticks, is_aligned: true };
}
