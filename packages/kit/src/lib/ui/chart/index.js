/** @typedef {import("./chart.js").ChartMotion} ChartMotion */
/** @typedef {import("./chart.js").ChartSeriesOrder} ChartSeriesOrder */
/** @typedef {import("./chart.js").ChartZoomBounds} ChartZoomBounds */
/** @typedef {import("./rangeCache.js").ChartRangeRequest} ChartRangeRequest */
/** @template T @typedef {import("./rangeCache.js").ChartRangeSnapshot<T>} ChartRangeSnapshot */
/** @template T @typedef {import("./rangeCache.js").ChartRangeHit<T>} ChartRangeHit */
/** @typedef {import("./chart.js").ChartCoverageKind} ChartCoverageKind */
/** @typedef {import("./chart.js").ChartCoveragePeriod} ChartCoveragePeriod */
/** @typedef {import("./chart.js").ChartCoverageDetailsProps} ChartCoverageDetailsProps */
/** @typedef {import("./mergePlan.js").MergeChartType} MergeChartType */
/**
 * @template {{ id: string; type: MergeChartType; unit?: string | null }} T
 * @typedef {import("./mergePlan.js").MergedCardPlan<T>} MergedCardPlan
 */

export { default as ChartCoverageDetails } from "./CoverageDetails.svelte";
export { default as ChartCartesian } from "./Chart.svelte";
export { default as ChartArea } from "./Area.svelte";
export { default as ChartLine } from "./Line.svelte";
export { default as ChartColumn } from "./Column.svelte";
export { default as ChartMarker } from "./Marker.svelte";
export { default as ChartTrends } from "./Trends.svelte";
export { default as ChartProjection } from "./Projection.svelte";
export { default as ChartProjectionColumn } from "./ProjectionColumn.svelte";
export { default as ChartStackedProjectionColumn } from "./StackedProjectionColumn.svelte";
export { default as ChartUncertainty } from "./Uncertainty.svelte";
export { default as ChartForecastBoundary } from "./ForecastBoundary.svelte";
export { default as ChartForecastControl } from "./ForecastControl.svelte";
export { default as ChartAxisX } from "./AxisX.svelte";
export { default as ChartAxisY } from "./AxisY.svelte";
export { default as ChartBrushControl } from "./BrushControl.svelte";
export { default as ChartBrush } from "./Brush.svelte";
export { default as ChartAnnotation } from "./Annotation.svelte";
export { default as ChartRadial } from "./Radial.svelte";
/** @typedef {import("./breakdown.js").BreakdownOrder} BreakdownOrder */
/** @typedef {import("./breakdown.js").BreakdownOrientation} BreakdownOrientation */
/** @typedef {import("./breakdown.js").BreakdownBarScale} BreakdownBarScale */
/** @typedef {import("./breakdown.js").BreakdownRow} BreakdownRow */
/** @typedef {import("./breakdown.js").BreakdownSeriesRow} BreakdownSeriesRow */
/** @typedef {import("./chart.js").BreakdownChartDataSeries} BreakdownChartDataSeries */
export { default as ChartBreakdown } from "./Breakdown.svelte";
export { default as ChartCalendar } from "./Calendar.svelte";
export { default as ChartScatter } from "./Scatter.svelte";
export { default as ChartScatterMark } from "./ScatterMark.svelte";
export { default as ChartRadar } from "./Radar.svelte";
export { default as ChartGauge } from "./Gauge.svelte";
// Linear twin of ChartGauge: same value-against-max question, different geometry. Lived in
// its own ui/meter directory until it gained segments, which made it a stacked bar mark.
export { default as ChartMeter } from "./Meter.svelte";
export { default as ChartMeterGroup } from "./MeterGroup.svelte";
export { default as ChartStat } from "./Stat.svelte";
export { default as ChartStatGroup } from "./StatGroup.svelte";
export { default as ChartTileGroup } from "./TileGroup.svelte";
export { default as ChartGantt } from "./Gantt.svelte";
export { default as ChartUptime } from "./Uptime.svelte";
export { default as ChartSunburst } from "./Sunburst.svelte";
/** @typedef {import("./cellGrid.js").CellGridDimension} CellGridDimension */
/** @typedef {import("./cellGrid.js").CellGridCell} CellGridCell */
export { default as ChartCellGrid } from "./CellGrid.svelte";
// The hour labels a cell grid, a breakdown and the apps' folded categories share.
export { formatHourLabel, formatHourTick } from "./cellGrid.js";
export { default as ChartSparkline } from "./Sparkline.svelte";
export { default as ChartChange } from "./Change.svelte";
export { default as ChartSkeleton } from "./Skeleton.svelte";
export { default as ChartPreview } from "./Preview.svelte";
export { default as ChartTooltip } from "./Tooltip.svelte";
export { default as ChartLabel } from "./Label.svelte";
export { default as ChartTimeSeriesControls } from "./TimeSeriesControls.svelte";
export { default as ChartTimeRangePicker } from "./TimeRangePicker.svelte";
export { CHART_CURVES } from "./chartCurves.enum.js";
// Exported so surfaces that present the same buckets as a chart — summary tables, CSV exports —
// name them identically. A bucket's identity must not depend on which component renders it.
export {
  bucketTooltipFormat,
  detectBucketCalendar,
  detectBucketInterval,
  formatBucket,
  floorToBucket,
  bucketEndFor
} from "./buckets.js";
export {
  extent,
  group,
  max,
  mean,
  min,
  rollup,
  smallestTimeStepMs,
  sum,
  toTimeRows
} from "./math.js";
export { createTimeSeriesState } from "./timeseries.svelte.js";
export { createChartTimeRangeState } from "./time-range.svelte.js";
/** @typedef {import("./units.js").ColumnUnit} ColumnUnit */
export { addUnits, resolveColumnUnit } from "./units.js";
// The forecasting maths is exported alongside the marks because a caller almost always needs both:
// fit a model from measured rows, then hand the result to a mark to draw. Keeping the fit private
// would force every app to reimplement it, which is exactly the duplication this replaces.
export {
  buildDisplayBuckets,
  findBestFit,
  fitModel,
  isLowConfidenceForecast,
  predictRegression,
  resolveDisplayInterval,
  REGRESSION_TYPES
} from "./projection.js";
export { buildForecastRows, buildUncertainty, predictionInterval } from "./uncertainty.js";
/** @typedef {import("./trendVerdict.js").TrendVerdict} TrendVerdict */
export { resolveTrendVerdict } from "./trendVerdict.js";
// Rule order is severity order (first rule = worst). Exported so a caller folding several series
// into one strip resolves "the worst value" the same way merged cells do, instead of Math.min.
export { classifyUptimePriority, matchesUptimeRule } from "./uptimeRules.js";

export { createChartRangeCache } from "./rangeCache.js";

export { planMergedCard } from "./mergePlan.js";
