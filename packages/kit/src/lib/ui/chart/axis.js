/**
 * Axis tuning shared by the container and `<ChartAxisX>`, which have to agree about granularity:
 * the container rounds the domain against the same tick count the axis then picks ticks from.
 */

/** Most ticks an x axis will draw, and the count a continuous domain is rounded against. */
export const X_MAX_TICKS = 6;

/** Fewest ticks worth drawing before the axis stops thinning. */
export const X_MIN_TICKS = 2;

/**
 * Per-character width of a `text-xs` axis label, measured at the WIDE end of the rendered date
 * formats. Under-estimating lets a tick set pass the fit test and then collide on screen.
 */
export const X_CHAR_PX = 6.2;

/** Clear space required between two adjacent labels. */
export const X_LABEL_GAP_PX = 15;

/**
 * Most ticks a bucket axis will draw. One over `X_MAX_TICKS` because its steps are calendar units:
 * a seven-day range gets a label per day, where six would drop it to every other day.
 */
export const X_MAX_BUCKET_TICKS = 7;

/**
 * Strides a band axis labels at, finest first: the steps a day of hours divides into, as the bucket
 * axis' hour strides do, so an hour-of-day axis labels 12a, 3a, 6a rather than 12a, 7a, 2p. Past
 * the last, strides grow in whole multiples of it.
 */
export const X_BAND_TICK_STRIDES = [1, 2, 3, 4, 6, 8, 12];

/**
 * Which categories a band axis labels, as positions: every `stride`-th one from the first, at the
 * finest stride whose labels clear each other by `X_LABEL_GAP_PX`, the fit test the time axis uses,
 * measured with the same per-character width and four-character floor. `maxTicks`, when given, caps
 * the count, as `ticks` does on a time axis.
 *
 * @param {{ categories: string[]; width: number; maxTicks?: number }} options
 * @returns {number[]}
 */
export function selectBandTicks({ categories, width, maxTicks }) {
  if (!categories.length || width <= 0) return [];

  const step_px = width / categories.length;
  const label_px = Math.max(4, ...categories.map((category) => category.length)) * X_CHAR_PX;
  let needed = Math.max(1, Math.ceil((label_px + X_LABEL_GAP_PX) / step_px));

  if (maxTicks) needed = Math.max(needed, Math.ceil(categories.length / maxTicks));

  const coarsest = X_BAND_TICK_STRIDES[X_BAND_TICK_STRIDES.length - 1];
  const stride =
    X_BAND_TICK_STRIDES.find((candidate) => candidate >= needed) ??
    Math.ceil(needed / coarsest) * coarsest;

  /** @type {number[]} */
  const positions = [];

  for (let position = 0; position < categories.length; position += stride) {
    positions.push(position);
  }

  return positions;
}

/**
 * Marks a band chart draws: they place themselves only through `xAt`/`xEdges`, which a band scale
 * answers. Trends and projections fit over time, so on categories they would draw a fit nobody
 * asked for.
 */
export const X_BAND_MARK_TYPES = ["column", "line", "area", "scatter"];

/**
 * What a band chart was given that only means something on a time axis, by the name the caller
 * wrote: each time-only prop holding a value (`false` is no value), a sync key string, each mark
 * type outside `X_BAND_MARK_TYPES` once, then `ChartAnnotation`.
 *
 * @param {{
 *   timeProps: Record<string, unknown>;
 *   syncKey?: string | false;
 *   markTypes: string[];
 *   hasAnnotations: boolean;
 * }} options
 * @returns {string[]}
 */
export function listBandRefusals({ timeProps, syncKey, markTypes, hasAnnotations }) {
  const refused = Object.entries(timeProps)
    .filter(([, value]) => value !== undefined && value !== false)
    .map(([name]) => name);

  if (typeof syncKey === "string") refused.push("syncKey");

  for (const type of markTypes) {
    if (!X_BAND_MARK_TYPES.includes(type)) refused.push(`the ${type} mark`);
  }

  if (hasAnnotations) refused.push("ChartAnnotation");

  return [...new Set(refused)];
}
