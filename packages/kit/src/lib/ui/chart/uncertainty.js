import { DateTime } from "luxon";
import { predictRegression } from "./projection.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Two-sided 95% multiplier. A prototype uses the normal quantile rather than a t table. */
const Z_95 = 1.96;

/**
 * Free parameters per model, matching the API's own accounting.
 *
 * @type {Record<string, number>}
 */
const FREE_PARAMETERS = { linear: 2, exponential: 2, logarithmic: 2, logistic: 3, sinusoidal: 4 };

/**
 * Ceiling on projected rows per series. A runaway horizon (years of minutes) degrades to a
 * truncated projection instead of freezing the tab; real charts sit far below this because the API
 * caps its own bucket counts per range.
 */
const MAX_FORECAST_SLOTS = 1000;

/**
 * Models fitted by linearising an axis have their residuals measured in THAT space and the interval
 * transformed back, which is what makes an exponential band widen upward faster than it narrows
 * downward. That asymmetry is the honest shape for multiplicative growth.
 *
 * @param {string} type
 */
function residualSpace(type) {
  const identity = (/** @type {number} */ value) => value;

  if (type === "exponential") return { to: Math.log, from: Math.exp };

  return { to: identity, from: identity };
}

/**
 * @param {import("./projection.js").RegressionModel} model
 * @param {Date} date
 */
function daysFrom(model, date) {
  return (date.getTime() - model.reference_date.getTime()) / DAY_MS;
}

/**
 * @param {Date} date
 * @param {string} unit
 */
function advance(date, unit) {
  return DateTime.fromJSDate(date)
    .toUTC()
    .plus({ [unit]: 1 })
    .toJSDate();
}

/**
 * The residual geometry of a fit: everything an interval needs beyond the curve itself. One shared
 * derivation, so the per-date interval and the bucket aggregation cannot disagree about `s`.
 *
 * @param {{
 *   points: { x: Date; y: number | null }[];
 *   model: import("./projection.js").RegressionModel;
 * }} fit
 */
function fitGeometry({ points, model }) {
  const log_space = model.type === "exponential";
  const space = residualSpace(model.type);
  const measured = points.flatMap((one) =>
    typeof one.y === "number" && Number.isFinite(one.y) ? [{ x: one.x, y: one.y }] : []
  );

  // A log-space fit cannot describe a non-positive reading, so those rows carry no residual.
  const usable = log_space ? measured.filter((one) => one.y > 0) : measured;

  const free = FREE_PARAMETERS[model.type] ?? 2;
  const n = usable.length;

  if (n <= free) return null;

  const xs = usable.map((one) => daysFrom(model, one.x));
  const mean_x = xs.reduce((sum, one) => sum + one, 0) / n;
  const sxx = xs.reduce((sum, one) => sum + (one - mean_x) ** 2, 0);

  let sse = 0;

  for (const point of usable) {
    const predicted = predictRegression(model, point.x);

    if (!Number.isFinite(predicted)) continue;
    if (log_space && predicted <= 0) continue;

    sse += (space.to(point.y) - space.to(predicted)) ** 2;
  }

  const s = Math.sqrt(sse / (n - free));

  return { space, log_space, n, mean_x, sxx, s };
}

/**
 * A real prediction interval rather than a decoration.
 *
 * Two things widen it and only one is distance: the residual scatter the fit could not explain,
 * which is constant, and how far the point sits from the centre of the data the fit saw, which
 * grows. That second term is why a projection loses precision the further out it runs, so nothing
 * has to fake the decay.
 *
 * @param {{
 *   points: { x: Date; y: number | null }[];
 *   model: import("./projection.js").RegressionModel | null;
 * }} fit
 * @returns {(date: Date) => { lo: number; hi: number; expected: number } | null}
 */
export function predictionInterval({ points, model }) {
  if (!model) return () => null;

  const geometry = fitGeometry({ points, model });

  if (!geometry) return () => null;

  const { space, log_space, n, mean_x, sxx, s } = geometry;
  const fitted = model;

  return (date) => {
    const expected = predictRegression(fitted, date);

    if (!Number.isFinite(expected)) return null;
    if (log_space && expected <= 0) return null;

    const x = daysFrom(fitted, date);
    // The leading `1 +` is what makes this a PREDICTION interval rather than a confidence interval
    // on the mean: it covers where a single future observation lands, not where the curve sits.
    const spread = sxx > 0 ? Math.sqrt(1 + 1 / n + (x - mean_x) ** 2 / sxx) : 1;
    const margin = Z_95 * s * spread;

    const centre = space.to(expected);
    const lo = space.from(centre - margin);
    const hi = space.from(centre + margin);

    return {
      expected,
      lo: Number.isFinite(lo) ? lo : expected,
      hi: Number.isFinite(hi) ? hi : expected
    };
  };
}

/**
 * One row per DISPLAY bucket, carrying everything a treatment needs.
 *
 * The interval is aggregated the same way the values are, for the same reason the projection is: a
 * monthly column sums thirty daily predictions, so an interval evaluated once per day is thirty
 * times too small against it and the whisker collapses onto the axis.
 *
 * A bucket's margin keeps the two ways a daily prediction is wrong APART, because they aggregate
 * differently. NOISE — the scatter the fit never explained — is independent across slots: thirty
 * daily errors of ±m partly cancel and add to only ±m√30, so it combines in quadrature. PARAMETER
 * DRIFT — the fitted curve itself being slightly off — is the same error in the same direction in
 * every slot: a slope estimated a touch high overshoots every future day at once, so nothing
 * cancels and it adds in full. Folding both into one quadrature (the obvious shortcut) roughly
 * halved a monthly bucket's stated margin, and the understatement grew with the horizon. The drift
 * term below is the exact covariance sum, Var(Σŷ) = s²(m²/n + (Σ(xᵢ−x̄))²/Sxx); the log-space fit
 * aggregates via the delta method (per-slot sd ≈ prediction × log-space sd), since a sum of
 * lognormals has no closed form.
 *
 * @param {{
 *   points: { x: Date; y: number | null }[];
 *   model: import("./projection.js").RegressionModel | null;
 *   buckets: { x: Date; total?: number | null }[];
 *   boundary: Date;
 *   baseInterval?: string;
 *   displayInterval?: string;
 *   aggregate?: "sum" | "average";
 * }} opts
 * @returns {{ x: Date; expected: number; lo: number; hi: number; projected: boolean }[]}
 */
export function buildUncertainty({
  points,
  model,
  buckets,
  boundary,
  baseInterval = "day",
  displayInterval = "day",
  aggregate = "average"
}) {
  if (!model || !buckets.length) return [];

  // Captured after the guard so the loop below sees a non-null model without a cast.
  const fitted = model;
  const geometry = fitGeometry({ points, model: fitted });

  if (!geometry) return [];

  const { log_space, n, mean_x, sxx, s } = geometry;
  const boundary_ms = boundary.getTime();
  // A non-negative series cannot dip below zero, and a band claiming it could drags the whole
  // y-domain under the axis.
  const non_negative = points.every((one) => !Number.isFinite(one.y) || (one.y ?? 0) >= 0);

  // A bucket runs until the next one starts. The LAST runs one DISPLAY interval past its own start,
  // not one base slot: advancing by a day there gave a monthly bucket a single day of margin and
  // dropped its whisker to the axis.
  const ends = buckets.map((bucket, index) =>
    index + 1 < buckets.length ? buckets[index + 1].x : advance(bucket.x, displayInterval)
  );

  return buckets.flatMap((bucket, index) => {
    let expected_sum = 0;
    let slot_count = 0;

    // The drift accumulators form the vector sum behind the exact covariance term. The weight is 1
    // in identity space and the prediction itself under the delta method.
    let noise_sq = 0;
    let drift_n = 0;
    let drift_x = 0;
    let projected_count = 0;

    for (let slot = new Date(bucket.x); slot < ends[index]; slot = advance(slot, baseInterval)) {
      const raw_predicted = predictRegression(fitted, slot);

      if (!Number.isFinite(raw_predicted)) continue;
      if (log_space && raw_predicted <= 0) continue;

      // The curve clamps as well as the bound: a declining fit crossing zero on a non-negative
      // series flatlines rather than projecting readings the metric cannot take, which would also
      // drag the shared y-domain below the axis.
      const predicted = non_negative ? Math.max(0, raw_predicted) : raw_predicted;

      expected_sum += predicted;
      slot_count += 1;

      // Only the PROJECTED slots contribute doubt. A bucket straddling the boundary is part
      // measurement, so its margin covers the remainder rather than the whole bar.
      if (slot.getTime() >= boundary_ms) {
        const weight = log_space ? predicted : 1;

        noise_sq += weight * weight;
        drift_n += weight;
        drift_x += weight * (daysFrom(fitted, slot) - mean_x);
        projected_count += 1;
      }
    }

    if (!slot_count) return [];

    const expected = aggregate === "average" ? expected_sum / slot_count : expected_sum;

    const drift_sq = drift_n ** 2 / n + (sxx > 0 ? drift_x ** 2 / sxx : 0);
    const combined = Z_95 * s * Math.sqrt(noise_sq + drift_sq);
    const margin = aggregate === "average" ? combined / slot_count : combined;

    const projected = projected_count > 0;

    // Centred on the bucket's OWN value where it has one, not on the model's. They differ wherever a
    // bucket contains any measurement: `expected` is the curve everywhere, while `total` is what was
    // recorded until the boundary. Centring on the curve produced a hybrid bar drawn at 2,811 with a
    // range of 2,766 to 2,790 -- an interval excluding the value it described. Doing it here rather
    // than in each mark is what keeps the line, the band, the region and the tooltip agreeing.
    const centre = typeof bucket.total === "number" ? bucket.total : expected;
    let lower_bound = centre;

    if (projected && non_negative) lower_bound = Math.max(0, centre - margin);
    else if (projected) lower_bound = centre - margin;

    return [
      {
        x: bucket.x,
        expected: centre,
        // Inside the measured window there is nothing to be uncertain about: the reading is known.
        lo: lower_bound,
        hi: projected ? centre + margin : centre,
        projected
      }
    ];
  });
}

/**
 * The app path: rows for a series whose model the API already fitted, over data that is ALREADY at
 * display cadence. Measured rows pass through untouched and one projected row per interval follows,
 * up to `until`. No refit and no re-bucketing: the API owns the fit, and the drawn extension has to
 * be the same curve the trend line draws.
 *
 * "Projected" means the bucket HAS NOT FINISHED HAPPENING — the same rule the API's own fit uses
 * when it excludes the in-progress bucket. Three consequences, each one a bug when it was defined
 * any other way:
 *
 * - The in-progress bucket is projected even though a partial reading exists for it, so the dashed
 *   curve shows the full-bucket expectation instead of spiking off today's half-day count.
 * - The partial reading is excluded from the residual estimate, whose `s` otherwise more than doubles
 *   every morning on count-class metrics and shrinks back through the day.
 * - Projection never starts before `floor(now)`: a series that went quiet days ago keeps its trailing
 *   gaps as measured emptiness rather than having history rewritten as forecast.
 *
 * Rows carry both `y` and `expected` so ONE array feeds every forecast mark: `ChartProjection`
 * reads `y`, `ChartUncertainty` reads `expected`/`lo`/`hi`.
 *
 * When the measured data is non-negative, the interval's low bound clamps at zero: a count cannot
 * be −30, and drawing a band that says it could drags the whole y-domain below the axis.
 *
 * @param {{
 *   points: { x: Date; y: number | null }[];
 *   model: import("./projection.js").RegressionModel | null;
 *   until: Date;
 *   interval: string;
 *   now?: Date;
 * }} opts
 * @returns {{
 *   rows: {
 *     x: Date;
 *     y: number | null;
 *     expected: number | null;
 *     lo: number | null;
 *     hi: number | null;
 *     projected: boolean;
 *   }[];
 *   boundary: Date | null;
 * }}
 */
export function buildForecastRows({ points, model, until, interval, now = new Date() }) {
  const now_ms = now.getTime();

  const rows = points.map((one) => {
    const y = Number.isFinite(one.y) ? one.y : null;

    return { x: one.x, y, expected: y, lo: y, hi: y, projected: false };
  });

  const first_incomplete = DateTime.fromJSDate(now)
    .toUTC()
    .startOf(/** @type {any} */ (interval))
    .toJSDate();

  // The completed measurements are the only rows the residual estimate may see.
  const fit_points = points.filter((one) => advance(one.x, interval).getTime() <= now_ms);

  // The dashed curve shares a vertex with the last COMPLETE measurement, when one sits directly
  // before the projection. A stale series (data ended days ago) has no adjacent anchor, and gets a
  // detached projection rather than one bridging the silence.
  const anchor_x = DateTime.fromJSDate(first_incomplete)
    .toUTC()
    .minus({ [interval]: 1 })
    .toJSDate();

  const anchor =
    rows.find((one) => one.x.getTime() === anchor_x.getTime() && one.y !== null) ?? null;

  if (!model) return { rows, boundary: anchor?.x ?? null };

  const at = predictionInterval({ points: fit_points, model });
  const non_negative = fit_points.every((one) => typeof one.y !== "number" || one.y >= 0);

  let slot = new Date(first_incomplete);

  for (let guard = 0; guard < MAX_FORECAST_SLOTS && slot <= until; guard += 1) {
    const resolved = at(slot);
    // With too few points for an interval the projection still extends; it just carries no band.
    const raw_expected = resolved ? resolved.expected : predictRegression(model, slot);

    if (Number.isFinite(raw_expected)) {
      // Curve and bound clamp together: leaving the curve free while closing the band drew the
      // dashed line below its own floor and reported nothing in the tooltip.
      const expected = non_negative ? Math.max(0, raw_expected) : raw_expected;
      const lo = resolved ? resolved.lo : raw_expected;
      const hi = resolved ? resolved.hi : raw_expected;

      rows.push({
        x: slot,
        y: expected,
        expected,
        lo: non_negative ? Math.max(0, Math.min(lo, expected)) : lo,
        hi: non_negative ? Math.max(hi, expected) : hi,
        projected: true
      });
    }

    slot = advance(slot, interval);
  }

  return { rows, boundary: anchor?.x ?? null };
}
