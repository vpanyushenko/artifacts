/**
 * Which way a series is heading over its measured window, decided by the seasonal Mann-Kendall test
 * with Sen's slope: the standard trend test for spiky and seasonal data. Both read the ORDER of the
 * readings rather than their size, so a 600 ms spike counts as one high hour, not as ten average
 * ones, and comparing each hour only with the same hour on other days (each month with the same
 * month in other years) keeps a seasonal swing from hiding the trend under it.
 *
 * `flat` is a finding, not a default: the series is flat only when even the steepest change the
 * data cannot rule out stays inside its normal spread, when nothing compared ever moved, or when
 * its whole range is too small to be a material change. Too few or too scattered points for that
 * read `unclear`. `rate` is Sen's slope: the median change per bucket. `change` is that slope
 * carried across the measured window. Sen's slope reads 0 when most pairs tie, as in sparse counts;
 * the halves of the window then decide whether a direction is material, and rate and change stay 0,
 * since a mean of halves would let one spike set the size.
 *
 * @typedef {{
 *   direction: "up" | "down" | "flat" | "unclear";
 *   rate: number;
 *   change: number;
 * }} TrendVerdict
 */

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * The cycle each bucket size repeats on: the hour of the day, the day of the week, the month of the
 * year. Minutes have none worth testing within the ranges the API serves them for.
 *
 * @type {Record<string, number>}
 */
const SEASON_LENGTHS = { hour: 24, day: 7, month: 12 };

/** A direction needs evidence at least this many standard errors strong... */
const SIGNIFICANCE_Z = 3;

/** ...and a change across the window of at least this share of the series' median. */
const MATERIAL_CHANGE = 0.05;

/** Flat is judged against the 95% interval of Sen's slope: the slopes the data cannot rule out. */
const FLAT_BOUND_Z = 1.96;

/**
 * The test compares every pair of points; past this many it tests the medians of consecutive blocks
 * instead. Blocks rather than every k-th point, which can lock onto one phase of an oscillation and
 * report its slope.
 */
const MAX_TESTED_POINTS = 500;

/**
 * Bucket position as a whole number, so gaps keep their width and every slope is per bucket.
 * Buckets sit on UTC boundaries, so these divide exactly; rounding only absorbs float error.
 *
 * @param {Date} date
 * @param {string | null | undefined} interval
 * @returns {number | null}
 */
function bucketOrdinal(date, interval) {
  const ms = date.getTime();

  switch (interval) {
    case "minute":
      return Math.round(ms / MINUTE_MS);
    case "hour":
      return Math.round(ms / HOUR_MS);
    case "day":
      return Math.round(ms / DAY_MS);
    // A local week can be an hour short or long across a clock change; rounding keeps it one step.
    case "week":
      return Math.round(ms / (7 * DAY_MS));
    case "month":
      return date.getUTCFullYear() * 12 + date.getUTCMonth();
    default:
      return null;
  }
}

/** @param {ArrayLike<number>} values */
function medianOf(values) {
  const sorted = Float64Array.from(values).sort();
  const middle = sorted.length >> 1;

  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** @param {number} count */
function kendallVariance(count) {
  return (count * (count - 1) * (2 * count + 5)) / 18;
}

/**
 * @param {{ ordinal: number; y: number }[]} samples
 * @param {number} width
 */
function mergeBlocks(samples, width) {
  /** @type {{ ordinal: number; y: number }[]} */
  const blocks = [];

  for (let start = 0; start < samples.length; start += width) {
    const block = samples.slice(start, start + width);

    blocks.push({
      ordinal: block.reduce((sum, sample) => sum + sample.ordinal, 0) / block.length,
      y: medianOf(block.map((sample) => sample.y))
    });
  }

  return blocks;
}

/**
 * Mann-Kendall over the pairs that share a season, and Sen's slope over those same pairs. `max_z`
 * is what a perfectly steady climb of this shape would score.
 *
 * @param {{ ordinal: number; y: number }[]} samples
 * @param {number} period
 */
function testSeasons(samples, period) {
  /** @type {Map<number, { ordinal: number; y: number }[]>} */
  const seasons = new Map();

  for (const sample of samples) {
    // Merged blocks carry fractional ordinals, which `% 1` would split into separate seasons.
    const season = period === 1 ? 0 : ((sample.ordinal % period) + period) % period;
    const existing = seasons.get(season);

    if (existing) existing.push(sample);
    else seasons.set(season, [sample]);
  }

  let score = 0;
  let variance = 0;
  let untied_variance = 0;
  let pair_count = 0;
  /** @type {number[]} */
  const slopes = [];

  for (const members of seasons.values()) {
    const count = members.length;

    for (let a = 0; a < count; a++) {
      for (let b = a + 1; b < count; b++) {
        const rise = members[b].y - members[a].y;
        const run = members[b].ordinal - members[a].ordinal;

        score += Math.sign(rise);

        if (run !== 0) slopes.push(rise / run);
      }
    }

    pair_count += (count * (count - 1)) / 2;

    /** @type {Map<number, number>} */
    const ties = new Map();

    for (const member of members) ties.set(member.y, (ties.get(member.y) ?? 0) + 1);

    let tie_variance = 0;

    for (const tied of ties.values()) tie_variance += kendallVariance(tied);
    untied_variance += kendallVariance(count);
    variance += kendallVariance(count) - tie_variance;
  }

  return {
    max_z: pair_count ? (pair_count - 1) / Math.sqrt(untied_variance) : 0,
    z: variance > 0 ? (score - Math.sign(score)) / Math.sqrt(variance) : 0,
    variance,
    sorted_slopes: Float64Array.from(slopes).sort()
  };
}

/**
 * The edges of Sen's slope's interval (Hirsch, Slack and Smith 1982), read off the sorted pair
 * slopes at ranks set by the Mann-Kendall variance.
 *
 * @param {Float64Array} sorted_slopes
 * @param {number} variance
 */
function slopeBounds(sorted_slopes, variance) {
  const count = sorted_slopes.length;

  if (!count) return [0, 0];

  const half_width = FLAT_BOUND_Z * Math.sqrt(variance);
  const low = Math.max(0, Math.floor((count - half_width) / 2) - 1);
  const high = Math.min(count - 1, Math.ceil((count + half_width) / 2));

  return [sorted_slopes[low], sorted_slopes[high]];
}

/**
 * The change between the means of the window's first and last halves, carried across `span`.
 *
 * @param {{ ordinal: number; y: number }[]} samples
 * @param {number} span
 */
function halvesChange(samples, span) {
  const half = samples.length >> 1;
  const first = samples.slice(0, half);
  const last = samples.slice(samples.length - half);
  /** @param {{ ordinal: number; y: number }[]} list */
  const centre = (list) => list.reduce((sum, sample) => sum + sample.ordinal, 0) / list.length;
  /** @param {{ ordinal: number; y: number }[]} list */
  const level = (list) => list.reduce((sum, sample) => sum + sample.y, 0) / list.length;
  const run = centre(last) - centre(first);

  return run ? ((level(last) - level(first)) / run) * span : 0;
}

/**
 * The middle half of the readings: the span this series' normal wobble covers.
 *
 * @param {number[]} values
 */
function interquartileRange(values) {
  const sorted = Float64Array.from(values).sort();
  const at = (/** @type {number} */ share) => sorted[Math.floor(share * (sorted.length - 1))];

  return at(0.75) - at(0.25);
}

/**
 * @param {{ points: { x: Date; y: number | null }[]; interval?: string | null }} options `points`
 *   in time order.
 * @returns {TrendVerdict | null} Null when the series is too short for the test to ever show a
 *   direction, so a short climb is never called flat.
 */
export function resolveTrendVerdict({ points, interval }) {
  const measured = points.flatMap((point, index) =>
    typeof point.y === "number" && Number.isFinite(point.y)
      ? [{ ordinal: bucketOrdinal(point.x, interval) ?? index, y: point.y }]
      : []
  );

  const block_width = Math.ceil(measured.length / MAX_TESTED_POINTS);
  const tested = block_width > 1 ? mergeBlocks(measured, block_width) : measured;

  if (tested.length < 3) return null;

  const span = tested[tested.length - 1].ordinal - tested[0].ordinal;
  // A merged block spans several seasons, so merged samples compare as one.
  const season_length = block_width > 1 ? 1 : (SEASON_LENGTHS[interval ?? ""] ?? 1);
  // Same-season comparisons need at least two cycles to compare across.
  const seasonal =
    season_length > 1 && span >= 2 * season_length ? testSeasons(tested, season_length) : null;

  // Two or three cycles can leave too few same-season pairs to ever reach significance, where
  // comparing every pair still can.
  const test = seasonal && seasonal.max_z >= SIGNIFICANCE_Z ? seasonal : testSeasons(tested, 1);

  // Even a perfectly steady climb could not reach significance here: say nothing rather than flat.
  if (test.max_z < SIGNIFICANCE_Z) return null;

  const rate = test.sorted_slopes.length ? medianOf(test.sorted_slopes) : 0;
  const change = rate * span;
  const deciding_change = rate !== 0 ? change : halvesChange(tested, span);
  const values = tested.map((sample) => sample.y);
  const level = medianOf(values);
  const is_directional =
    Math.abs(test.z) >= SIGNIFICANCE_Z &&
    deciding_change !== 0 &&
    Math.abs(deciding_change) >= MATERIAL_CHANGE * Math.abs(level);

  /** @type {TrendVerdict["direction"]} */
  let direction = "unclear";

  if (is_directional) {
    // The rank test proved the direction; a mean of halves only judges its size.
    direction = test.z > 0 ? "up" : "down";
  } else {
    const lowest = Math.min(...values);
    const highest = Math.max(...values);
    const [low, high] = slopeBounds(test.sorted_slopes, test.variance);
    // Ties can pin both edges to 0 while the readings vary, and then the interval says nothing
    // about how large a change could be.
    const is_collapsed = low === 0 && high === 0 && highest !== lowest;
    const is_unmoved = test.variance === 0;
    const is_immaterial = highest - lowest < MATERIAL_CHANGE * Math.abs(level);
    const steepest_change = Math.max(Math.abs(low), Math.abs(high)) * span;
    const is_within_spread = !is_collapsed && steepest_change <= interquartileRange(values);

    if (is_unmoved || is_immaterial || is_within_spread) direction = "flat";
  }

  return { direction, rate, change };
}
