import { DateTime } from "luxon";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Mirrors `INTERVAL_LIMITS_CONFIGS` in `apps/api/src/configs/limits.configs.js`. The chart and the
 * API have to coarsen at the same spans, or extending a horizon redraws at a granularity the data
 * was never fetched at.
 *
 * @type {{ interval: "minute" | "hour" | "day" | "month"; max_days: number }[]}
 */
export const AUTO_INTERVAL_FLOORS = [
  { interval: "minute", max_days: 0.5 },
  { interval: "hour", max_days: 7.1 },
  { interval: "day", max_days: 100 },
  { interval: "month", max_days: Number.MAX_SAFE_INTEGER }
];

/**
 * Mirrors `getBestIntervalAndIncrement` (`metric.services.js`): the span picks a floor, and an
 * explicit choice is honoured only when it is COARSER than that floor. Finer than the floor would
 * let the bucket count explode, which is the whole reason the API clamps it too.
 *
 * @param {{ start: Date; end: Date; requested?: string }} options
 * @returns {"minute" | "hour" | "day" | "month"}
 */
export function resolveDisplayInterval({ start, end, requested }) {
  const days = Math.max(0, (end.getTime() - start.getTime()) / DAY_MS);
  const floor = AUTO_INTERVAL_FLOORS.find((one) => one.max_days >= days) ?? AUTO_INTERVAL_FLOORS[3];

  if (!requested || requested === "auto") return floor.interval;

  const asked = AUTO_INTERVAL_FLOORS.find((one) => one.interval === requested);
  const picked = asked && asked.max_days > floor.max_days ? asked : floor;

  return picked.interval;
}

/** @typedef {{ x: Date; y: number }} FitPoint */

/** @typedef {"linear" | "exponential" | "logarithmic" | "logistic" | "sinusoidal"} RegressionType */

/**
 * @typedef {{
 *   type: RegressionType;
 *   params: Record<string, number>;
 *   reference_date: Date;
 *   rSquared: number;
 *   equation: string;
 * }} RegressionModel
 */

/** The full set the API fits, in the order the picker lists them. */
export const REGRESSION_TYPES = /** @type {RegressionType[]} */ ([
  "linear",
  "exponential",
  "logarithmic",
  "logistic",
  "sinusoidal"
]);

/**
 * Param names and formulas match `apps/api/src/utils/regression.utils.js` exactly, because the
 * drawn line and the number a monitor would alert on have to be the same number. That guarantee
 * covers EVALUATION only: `fitModel` below solves logistic and sinusoidal differently from the
 * API's Levenberg-Marquardt, so a client-side fit may choose a different model than the API would.
 *
 * @param {RegressionModel} model
 * @param {Date} date
 * @returns {number}
 */
export function predictRegression(model, date) {
  const x = (date.getTime() - model.reference_date.getTime()) / DAY_MS;
  const { params } = model;

  switch (model.type) {
    case "linear":
      return params.slope * x + params.intercept;
    case "exponential":
      return params.coefficient * Math.exp(params.exponent * x);
    case "logarithmic":
      return params.intercept + params.coefficient * Math.log(x + 1);
    case "logistic":
      return params.upper_limit / (1 + params.a * Math.exp(-params.b * x));
    case "sinusoidal":
      return params.amplitude * Math.sin(params.frequency * x + params.phase) + params.offset;
    default:
      return 0;
  }
}

/**
 * @param {number[]} actual
 * @param {number[]} predicted
 */
function rSquared(actual, predicted) {
  const mean = actual.reduce((sum, one) => sum + one, 0) / actual.length;
  let residual = 0;
  let total = 0;

  for (let i = 0; i < actual.length; i++) {
    residual += (actual[i] - predicted[i]) ** 2;
    total += (actual[i] - mean) ** 2;
  }

  return total === 0 ? 0 : 1 - residual / total;
}

/**
 * Ordinary least squares over `(u, v)` pairs, which every model here reduces to after transforming
 * one or both axes.
 *
 * @param {number[]} u
 * @param {number[]} v
 */
function leastSquares(u, v) {
  const n = u.length;
  const mean_u = u.reduce((sum, one) => sum + one, 0) / n;
  const mean_v = v.reduce((sum, one) => sum + one, 0) / n;

  let covariance = 0;
  let variance = 0;

  for (let i = 0; i < n; i++) {
    covariance += (u[i] - mean_u) * (v[i] - mean_v);
    variance += (u[i] - mean_u) ** 2;
  }

  const slope = variance === 0 ? 0 : covariance / variance;

  return { slope, intercept: mean_v - slope * mean_u };
}

/**
 * Solve `y = D + P·sin(Bx) + Q·cos(Bx)` for a FIXED frequency, which is linear in its three
 * unknowns. The sinusoidal fit grid-searches the frequency and calls this for each candidate.
 *
 * @param {number[]} x
 * @param {number[]} y
 * @param {number} frequency
 */
function solveHarmonic(x, y, frequency) {
  const sin = x.map((one) => Math.sin(frequency * one));
  const cos = x.map((one) => Math.cos(frequency * one));
  const n = x.length;

  let s_ss = 0, s_cc = 0, s_sc = 0, s_s = 0, s_c = 0, s_ys = 0, s_yc = 0, s_y = 0; // prettier-ignore

  for (let i = 0; i < n; i++) {
    s_ss += sin[i] * sin[i];
    s_cc += cos[i] * cos[i];
    s_sc += sin[i] * cos[i];
    s_s += sin[i];
    s_c += cos[i];
    s_ys += y[i] * sin[i];
    s_yc += y[i] * cos[i];
    s_y += y[i];
  }

  // 3x3 normal equations by Cramer's rule.
  const m = [
    [s_ss, s_sc, s_s],
    [s_sc, s_cc, s_c],
    [s_s, s_c, n]
  ];

  const rhs = [s_ys, s_yc, s_y];

  /** @param {number[][]} a */
  const det3 = (a) =>
    a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) -
    a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) +
    a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);

  const base = det3(m);

  if (Math.abs(base) < 1e-12) return null;

  /** @param {number} column */
  const replaced = (column) => m.map((row, i) => row.map((cell, j) => (j === column ? rhs[i] : cell))); // prettier-ignore

  return {
    p: det3(replaced(0)) / base,
    q: det3(replaced(1)) / base,
    d: det3(replaced(2)) / base
  };
}

/**
 * @param {FitPoint[]} points
 * @param {RegressionType} type
 * @returns {RegressionModel | null}
 */
export function fitModel(points, type) {
  if (points.length < 2) return null;

  const reference_date = points[0].x;
  const days = points.map((one) => (one.x.getTime() - reference_date.getTime()) / DAY_MS);
  const values = points.map((one) => one.y);

  /** @type {RegressionModel | null} */
  let model = null;

  if (type === "linear") {
    const { slope, intercept } = leastSquares(days, values);

    model = {
      type,
      params: { slope, intercept },
      reference_date,
      rSquared: 0,
      equation: `y = ${slope.toFixed(2)}x + ${intercept.toFixed(2)}`
    };
  }

  if (type === "exponential") {
    // Fitted in log space, so a non-positive reading has no logarithm and the model is unavailable.
    if (values.some((one) => one <= 0)) return null;

    const { slope, intercept } = leastSquares(days, values.map(Math.log));
    const coefficient = Math.exp(intercept);

    model = {
      type,
      params: { coefficient, exponent: slope },
      reference_date,
      rSquared: 0,
      equation: `y = ${coefficient.toFixed(2)}e^(${slope.toFixed(4)}x)`
    };
  }

  if (type === "logarithmic") {
    // `x + 1` keeps the first point's logarithm finite, matching the API's own shift.
    const { slope, intercept } = leastSquares(
      days.map((one) => Math.log(one + 1)),
      values
    );

    model = {
      type,
      params: { intercept, coefficient: slope },
      reference_date,
      rSquared: 0,
      equation: `y = ${intercept.toFixed(2)} + ${slope.toFixed(2)}ln(x+1)`
    };
  }

  if (type === "logistic") {
    // Linearised around an estimated ceiling: `ln(c/y - 1) = ln(a) - b·x`. The API optimises
    // iteratively; this lands on the same shape and the same param names.
    const ceiling = Math.max(...values) * 1.05;
    const usable = values
      .map((value, index) => ({ value, index }))
      .filter((one) => one.value > 0 && one.value < ceiling);

    if (usable.length < 2) return null;

    const { slope, intercept } = leastSquares(
      usable.map((one) => days[one.index]),
      usable.map((one) => Math.log(ceiling / one.value - 1))
    );

    model = {
      type,
      params: { upper_limit: ceiling, a: Math.exp(intercept), b: -slope },
      reference_date,
      rSquared: 0,
      equation: `y = ${ceiling.toFixed(2)} / (1 + ${Math.exp(intercept).toFixed(2)}e^(-${(-slope).toFixed(4)}x))` // prettier-ignore
    };
  }

  if (type === "sinusoidal") {
    // Frequency is the one parameter that is not linear, so it is grid-searched over periods from
    // two samples up to the whole window and the best-scoring candidate wins.
    const span = days[days.length - 1] - days[0];

    if (span <= 0) return null;

    /** @type {RegressionModel | null} */
    let best = null;
    let best_score = -Infinity;

    for (let steps = 2; steps <= 60; steps++) {
      const period = span / (steps / 4);
      const frequency = (2 * Math.PI) / period;
      const solved = solveHarmonic(days, values, frequency);

      if (!solved) continue;

      const amplitude = Math.hypot(solved.p, solved.q);
      const candidate = {
        type,
        params: {
          amplitude,
          frequency,
          phase: Math.atan2(solved.q, solved.p),
          offset: solved.d,
          period
        },
        reference_date,
        rSquared: 0,
        equation: `y = ${amplitude.toFixed(2)} * sin(${frequency.toFixed(4)}x + ${Math.atan2(solved.q, solved.p).toFixed(2)}) + ${solved.d.toFixed(2)}` // prettier-ignore
      };

      const score = rSquared(
        values,
        points.map((one) => predictRegression(candidate, one.x))
      );

      if (score > best_score) {
        best_score = score;
        best = candidate;
      }
    }

    if (!best) return null;

    model = best;
  }

  if (!model) return null;

  model.rSquared = rSquared(
    values,
    points.map((one) => predictRegression(/** @type {RegressionModel} */ (model), one.x))
  );

  return model;
}

/** Matches `REGRESSION_CONFIGS.model_free_parameters`. */
const FREE_PARAMETERS = { linear: 2, exponential: 2, logarithmic: 2, logistic: 3, sinusoidal: 4 };

/** A non-linear model must beat linear's adjusted R² by this much to displace it. */
const LINEAR_PREFERENCE_MARGIN = 0.05;

/**
 * Scores every model by ADJUSTED R² and prefers linear on a near-tie, the same selection the API
 * runs.
 *
 * @param {FitPoint[]} points
 * @returns {{ best: RegressionModel | null; candidates: RegressionModel[] }}
 */
export function findBestFit(points) {
  const candidates = /** @type {RegressionModel[]} */ (
    REGRESSION_TYPES.map((type) => fitModel(points, type)).filter(Boolean)
  );

  if (!candidates.length) return { best: null, candidates: [] };

  // Both the degrees-of-freedom term and the too-small-sample policy match
  // `calculateAdjustedRSquared` in `apps/api/src/utils/regression.utils.js`. They must: a sample of
  // four scored as `n - k - 1` and falling back to raw R² hands a four-parameter sinusoid a score of
  // ~1.0 and it wins, where the API scores the same data at zero degrees of freedom, excludes the
  // model, and reports linear. The chart would then draw a wave over a trendline the API called a
  // straight line.
  const scored = candidates.map((model) => {
    const n = points.length;
    const degrees_of_freedom = n - FREE_PARAMETERS[model.type];
    const adjusted =
      degrees_of_freedom < 1
        ? -Infinity
        : 1 - ((1 - model.rSquared) * (n - 1)) / degrees_of_freedom;

    return { model, adjusted };
  });

  scored.sort((a, b) => b.adjusted - a.adjusted);

  const linear = scored.find((one) => one.model.type === "linear");
  const winner =
    linear && scored[0].model.type !== "linear" && scored[0].adjusted - linear.adjusted < LINEAR_PREFERENCE_MARGIN // prettier-ignore
      ? linear
      : scored[0];

  return { best: winner.model, candidates: candidates };
}

/**
 * @param {Date} date
 * @param {string} interval
 */
function floorTo(date, interval) {
  return DateTime.fromJSDate(date).toUTC().startOf(/** @type {any} */ (interval)).toJSDate();
}

/**
 * @param {Date} date
 * @param {string} interval
 */
function advance(date, interval) {
  return DateTime.fromJSDate(date)
    .toUTC()
    .plus({ [interval]: 1 })
    .toJSDate();
}

/**
 * @typedef {{
 *   x: Date;
 *   measured: number | null;
 *   projected: number | null;
 *   total: number | null;
 *   measured_fraction: number;
 *   kind: "measured" | "hybrid" | "projected";
 * }} DisplayBucket
 */

/**
 * Roll base-granularity slots into display buckets, projecting every slot the base window never
 * measured.
 *
 * The curve is evaluated at BASE granularity and the results are then aggregated, rather than
 * refitting at the display granularity. Refitting would make the trendline a function of the
 * horizon control, which is the same failure as refitting on brush.
 *
 * A bucket straddling the end of measured data is HYBRID: real for the slots that were measured,
 * projected for the rest. Drawn as a plain bar it understates badly, which is the whole reason the
 * split is carried this far up.
 *
 * @param {{
 *   measured: FitPoint[];
 *   model: RegressionModel | null;
 *   base_interval: string;
 *   display_interval: string;
 *   horizon: Date;
 *   aggregate?: "sum" | "average";
 * }} options
 * @returns {DisplayBucket[]}
 */
export function buildDisplayBuckets({
  measured,
  model,
  base_interval,
  display_interval,
  horizon,
  aggregate = "sum"
}) {
  if (!measured.length) return [];

  const measured_by_ms = new Map(measured.map((one) => [one.x.getTime(), one.y]));
  const first = measured[0].x;
  const last = measured[measured.length - 1].x;

  /** @type {Map<number, { measured: number[]; projected: number[] }>} */
  const buckets = new Map();

  for (
    let slot = floorTo(first, base_interval);
    slot <= horizon;
    slot = advance(slot, base_interval)
  ) {
    // prettier-ignore
    const key = floorTo(slot, display_interval).getTime();
    let bucket = buckets.get(key);

    if (!bucket) {
      bucket = { measured: [], projected: [] };
      buckets.set(key, bucket);
    }

    const value = measured_by_ms.get(slot.getTime());

    if (value !== undefined) {
      bucket.measured.push(value);
      continue;
    }

    // Past the measured window only. A gap INSIDE it stays empty: filling it with the curve would
    // redraw history the fit never saw as though it had been recorded.
    if (slot > last && model) bucket.projected.push(predictRegression(model, slot));
  }

  /** @param {number[]} values */
  const fold = (values) => {
    if (!values.length) return null;

    const sum = values.reduce((total, one) => total + one, 0);

    return aggregate === "average" ? sum / values.length : sum;
  };

  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([ms, bucket]) => {
      const measured_value = fold(bucket.measured);
      const projected_value = fold(bucket.projected);
      const slots = bucket.measured.length + bucket.projected.length;
      const combined = fold([...bucket.measured, ...bucket.projected]);
      /** @type {DisplayBucket["kind"]} */
      let kind = "hybrid";

      if (bucket.projected.length === 0) kind = "measured";
      else if (bucket.measured.length === 0) kind = "projected";

      return {
        x: new Date(ms),
        measured: measured_value,
        projected: projected_value,
        total: combined,
        measured_fraction: slots ? bucket.measured.length / slots : 0,
        kind
      };
    });
}

/** Below this, a fit explains too little of its history to trust what it extrapolates. */
export const LOW_CONFIDENCE_R_SQUARED = 0.3;

/**
 * How far a projection may climb out of a dead recent window, as a fraction of the series' own
 * historical peak, before it stops being a plausible recovery and starts being the model talking to
 * itself.
 */
const DEAD_SERIES_REVIVAL_FRACTION = 0.1;

/**
 * R squared collapses on flat data by construction: there is no variance to explain, so a perfectly
 * confident flat fit scores near zero. A series whose recent spread is within a few percent of its
 * level is flat, and its low score is not doubt.
 *
 * @param {number[]} recent
 * @param {number} median
 */
function isEffectivelyFlat(recent, median) {
  if (median <= 0) return false;

  const spread = Math.max(...recent) - Math.min(...recent);

  return spread / Math.abs(median) < 0.05;
}

/**
 * Whether a fitted forecast deserves a low-confidence warning. Two cheap, explainable signals: the
 * model explains almost none of the history, or the first projected bucket departs the
 * neighbourhood of the recent median by an order of magnitude, which is the tell of a flexible
 * model that chased noise in-sample and craters out-of-sample.
 *
 * @param {{
 *   points: { x: Date; y: number | null }[];
 *   model: { rSquared?: number } | null | undefined;
 *   rows: { projected: boolean; expected: number | null }[];
 * }} opts
 */
export function isLowConfidenceForecast({ points, model, rows }) {
  const measured = points.flatMap((point) => (typeof point.y === "number" ? [point.y] : []));
  const recent = measured.slice(-6);

  if (!recent.length) return false;

  const sorted = [...recent].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];

  if (
    model &&
    typeof model.rSquared === "number" &&
    model.rSquared < LOW_CONFIDENCE_R_SQUARED &&
    !isEffectivelyFlat(recent, median)
  )
    return true;

  const first = rows.find((row) => row.projected && typeof row.expected === "number");

  if (!first || first.expected === null) return false;

  // A dead series projecting nothing is not a warning; a dead series projecting a REVIVAL is the
  // clearest bad extrapolation there is, and R squared is no help against it — a curve that fits an
  // old peak well scores high while predicting that peak's return out of nothing.
  if (median <= 0) {
    const scale = measured.length ? Math.max(...measured) : 0;

    return scale > 0 && first.expected > scale * DEAD_SERIES_REVIVAL_FRACTION;
  }

  return first.expected < median * 0.25 || first.expected > median * 4;
}
