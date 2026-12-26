/** @typedef {import("./chart.d.ts").ChartCurve} ChartCurve */

/**
 * @type {Record<ChartCurve, ChartCurve>}
 * @readonly
 * @enum {ChartCurve}
 */
export const CHART_CURVES = {
  linear: "linear",
  step: "step",
  smooth: "smooth"
};
