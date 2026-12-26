/**
 * @typedef {"line"
 *   | "area"
 *   | "bar"
 *   | "scatter"
 *   | "pie"
 *   | "radar"
 *   | "gauge"
 *   | "stat"
 *   | "uptime"
 *   | "calendar"
 *   | "breakdown"
 *   | "heatmap"
 *   | "table"} MergeChartType
 */

/**
 * @template {{ id: string; type: MergeChartType; unit?: string | null }} T
 * @typedef {{
 *   unit: string;
 *   metrics: T[];
 *   right: { unit: string; metrics: T[] } | null;
 * }} MergedCardPlot
 */

/**
 * @template {{ id: string; type: MergeChartType; unit?: string | null }} T
 * @typedef {{
 *   stats: T[];
 *   tiles: T[];
 *   strips: T[];
 *   plots: MergedCardPlot<T>[];
 *   tables: T[];
 * }} MergedCardPlan
 */

/** @type {Record<MergeChartType, "stats" | "tiles" | "strips" | "plots" | "tables">} */
const ROW_BY_TYPE = {
  stat: "stats",
  pie: "tiles",
  radar: "tiles",
  gauge: "tiles",
  calendar: "tiles",
  breakdown: "tiles",
  heatmap: "tiles",
  uptime: "strips",
  line: "plots",
  area: "plots",
  bar: "plots",
  scatter: "plots",
  table: "tables"
};

/**
 * Where each chart of a merged card goes. A card stacks its rows in a fixed order, top to bottom:
 * stats; compact charts (pies, radars, gauges, calendars, breakdowns, heatmaps) side by side as
 * tiles; uptime strips; plots; then tables, one full-width series table per chart, since a table
 * never shares a plot. The strips sit directly above the plots because they share the plots' time
 * axis. Time charts with the same unit share a plot. Exactly two units share one plot, the second
 * unit's charts on its right-hand axis (`right`); three or more get a plot per unit, since a plot
 * has only two sides. A plot draws one bar chart at most: bars of two charts would split every
 * bucket into lanes that their forecasts do not follow, so each further bar chart gets a plot of
 * its own unit. Inside every row the charts keep the order they were given in.
 *
 * @template {{ id: string; type: MergeChartType; unit?: string | null }} T
 * @param {T[]} charts
 * @returns {MergedCardPlan<T>}
 */
export function planMergedCard(charts) {
  /** @type {MergedCardPlan<T>} */
  const plan = { stats: [], tiles: [], strips: [], plots: [], tables: [] };
  /** @type {{ unit: string; metrics: T[] }[]} */
  const units = [];

  for (const chart of charts) {
    const row = ROW_BY_TYPE[chart.type];

    if (row !== "plots") {
      plan[row].push(chart);
      continue;
    }

    const unit = chart.unit ?? "";
    const group = units.find((one) => one.unit === unit);

    if (group) group.metrics.push(chart);
    else units.push({ unit, metrics: [chart] });
  }

  const bar_count = units.reduce(
    (count, group) => count + group.metrics.filter((chart) => chart.type === "bar").length,
    0
  );

  if (units.length === 2 && bar_count <= 1) {
    plan.plots.push({ unit: units[0].unit, metrics: units[0].metrics, right: units[1] });
    return plan;
  }

  for (const group of units) {
    const first_bar = group.metrics.find((chart) => chart.type === "bar");
    const shared = group.metrics.filter((chart) => chart.type !== "bar" || chart === first_bar);

    plan.plots.push({ unit: group.unit, metrics: shared, right: null });
    for (const chart of group.metrics) {
      if (chart.type === "bar" && chart !== first_bar) {
        plan.plots.push({ unit: group.unit, metrics: [chart], right: null });
      }
    }
  }

  return plan;
}
