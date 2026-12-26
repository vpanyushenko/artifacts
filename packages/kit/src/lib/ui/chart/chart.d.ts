import type { Snippet } from "svelte";
import type { BreakdownBarScale, BreakdownOrder, BreakdownOrientation } from "./breakdown.js";

export type ChartMotion = "smooth" | "off";

/**
 * `ranked` orders a cartesian chart's series by total, biggest first; `given` keeps the order their
 * keys first appear in the rows. The order decides stacking, the tooltip rows and which series
 * `maxSeries` keeps.
 */
export type ChartSeriesOrder = "ranked" | "given";

/**
 * How far a cartesian chart's `zoomGestures` may take its range. `start` and `end` are the earliest
 * and latest instants it shows (on a bucketed chart, whole buckets: `end` reaches the end of the
 * bucket it falls in, as `xMax` does); `minSpanMs` and `maxSpanMs` are the narrowest and widest
 * span. Each one left out falls back to the rows the chart has.
 */
export type ChartZoomBounds = {
  start?: Date;
  end?: Date;
  minSpanMs?: number;
  maxSpanMs?: number;
};

export type ChartCoverageKind =
  "mapping" | "hint" | "time" | "recovery" | "excluded" | "current" | "complete";

export type ChartCoveragePeriod = {
  start: Date;
  end: Date;
  state: "complete" | "partial" | "so_far";
};

export type ChartCoverageDetailsProps = {
  title: string;
  message: string;
  kind: ChartCoverageKind;
  periods?: ChartCoveragePeriod[];
  timezone?: string;
  caption?: string;
  next?: string;
  children?: Snippet;
  class?: string;
};

export type Color =
  | "blue"
  | "red"
  | "amber"
  | "green"
  | "teal"
  | "purple"
  | "pink"
  | "gray"
  | "lime"
  | "indigo"
  | "fuchsia"
  | "orange";

export type ChartCurve = "linear" | "smooth" | "step";

/**
 * A key to read off each row, or a function computing the value. Functions receive the row index so
 * a caller can derive a value from position.
 */
export type ChartChannel = string | ((row: any, index: number) => any);

/**
 * Calendar granularity of a bucketed time series. May be declared or detected from the data: see
 * `detectBucketInterval` in `buckets.js`. A week, a local Monday to the next as the time axis ticks
 * weeks, is only ever declared. `null` means the series is a set of instants, not spans, and is
 * drawn continuously.
 */
export type ChartBucketInterval = "minute" | "hour" | "day" | "week" | "month";

export type ChartAnnotationValue = Date | string | number;

export type ChartAnnotationItem<Value extends ChartAnnotationValue = Date | string> = {
  id?: string;
  start: Value;
  end?: Value | null;
  label?: string;
};

export type AxisXProps = {
  tickMarks?: boolean;
  gridlines?: boolean;
  tickMarkLength?: number;
  baseline?: boolean;
  snapLabels?: boolean;
  format?: (d: any) => string;
  ticks?: number | Array<number> | Function;
  tickGutter?: number;
  dx?: number;
  dy?: number;
};

export type AxisYProps = {
  tickMarks?: boolean;
  gridlines?: boolean;
  labelPosition?: "even" | "above";
  snapBaselineLabel?: boolean;
  tickMarkLength?: number;
  baseline?: boolean;
  snapLabels?: boolean;
  format?: (d: any) => string;
  ticks?: number | Array<number> | Function;
  tickGutter?: number;
  dx?: number;
  dy?: number;
  charPixelWidth?: number;
};

/** `y: null` is a gap (no measurement): lines break, bars skip, tooltips show "n/a". */
export type CartesianChartDataSeries = { x: Date; y: number | null; z: string };

export type CartesianChartProps = {
  data: CartesianChartDataSeries[];
  trends?: CartesianChartDataSeries[];
  x?: string;
  y?: string;
  z?: string;
  /**
   * `band` lays x out as categories in equal slots (an hour of day, a weekday, a block type), read
   * off each row's `x` as a string or a number. The time-only props (`showBrush`, `onbrush`,
   * `xMin`, `xMax`, `bucketInterval`, `snapTo`, `minResolution`, `currentTime`, `incompleteFrom`,
   * `pendingRanges`, `onhover`), a `syncKey` string, marks other than column, line, area and
   * scatter, and `ChartAnnotation` are refused with an error naming them; the chart stays out of
   * its Card's shared cursor and range.
   */
  xScale?: "time" | "band";
  /**
   * Band only: the categories in axis order, including any with no rows. Values the rows carry
   * beyond these follow in first-seen order.
   */
  categories?: (string | number)[];
  /** Band only: the category under the cursor once per change, and null when it leaves. */
  oncategoryhover?: (category: string | null) => void;
  showBrush?: boolean;
  onbrush?: (start: Date, end: Date) => void;
  showTrends?: boolean;
  stackData?: boolean;
  showTooltip?: boolean;
  children?: Snippet;
  colors?: { label: string; color: Color | string }[];
  curve?: ChartCurve;
  timezone?: "local" | "utc";
  units?: string | null;
  /** Names the chart in its label row, the one every chart shares (ChartLabel). */
  label?: string;
  /** A short line under the label: a unit, the range a value covers, a total. */
  caption?: string;
  syncKey?: string | false;
};

export type RadialChartDataSeries = { x: Date; y: number; z: string };

export type RadialChartProps = {
  motion?: ChartMotion;
  data: RadialChartDataSeries[];
  x?: string;
  y?: string;
  z?: string;
  /**
   * The label each slice shows, keyed by its `z`. Slices are told apart by `z`, so two that share a
   * label stay two slices; a `z` with no entry shows itself.
   */
  seriesLabels?: Record<string, string>;
  /** Largest width of the pie itself, in pixels. The pie shrinks below it with its container. */
  size?: number;
  /**
   * Names the chart in its label row (ChartLabel) in place of the full summary line. The caption
   * reports the hovered slice, else `caption`, else the total for the frame on show.
   */
  label?: string;
  caption?: string;
  showBrush?: boolean;
  showTooltip?: boolean;
  children?: Snippet;
  colors?: { label: string; color: Color | string }[];
  timezone?: "local" | "utc";
  /** Snapshots at or after this instant are still filling and read "(so far)". */
  incompleteFrom?: Date;
  pendingRanges?: { start: Date; end: Date }[];
  units?: string | null;
  isPlaying?: boolean;
  currentIso?: string;
  syncKey?: string | false;
  annotations?: ChartAnnotationItem<Date | string>[];
  onannotationselect?: (annotations: ChartAnnotationItem<Date | string>[]) => void;
};

/** `y: null` is a gap: that group has no reading in that frame. */
export type BreakdownChartDataSeries = { x: Date | string | number; y: number | null; z: string };

export type BreakdownChartProps = {
  motion?: ChartMotion;
  /** The pie's rows: one reading per group `z` per frame `x`. Rows holding one `x` are one frame. */
  data: BreakdownChartDataSeries[] | any[];
  x?: ChartChannel;
  y?: ChartChannel;
  z?: ChartChannel;
  /**
   * The label each group shows, keyed by its `z`. Groups are told apart by `z`, so two that share a
   * label stay two rows; a `z` with no entry shows itself.
   */
  seriesLabels?: Record<string, string>;
  /**
   * `natural` keeps the groups' first-seen order (an hour of day, a weekday); `value` ranks groups
   * by their range total biggest first and `lowest` smallest first; `given` keeps the caller's
   * groups in the caller's order exactly, ranking and folding nothing.
   */
  order?: BreakdownOrder;
  /**
   * `vertical` draws columns on the cartesian band scale, `horizontal` a list of bars. Left unset,
   * natural order draws columns and every other order bars.
   */
  orientation?: BreakdownOrientation;
  /**
   * Value and lowest order: groups past this rank over the whole range fold into one `Other (N)`
   * row.
   */
  maxSeries?: number;
  otherLabel?: string;
  /**
   * The `z` of a group the caller already folded (a server's `Other (N)`). It is the Other row
   * under its own label: never ranked or counted in `maxSeries`, gray and pinned last in bars,
   * named in the caption in columns, and part of every frame's total.
   */
  otherSeries?: string;
  units?: string | null;
  /** `single` draws every real group in `color`; `by_series` colors each group as a pie does. */
  colorMode?: "single" | "by_series";
  color?: Color;
  /**
   * `by_series`: pinned colors per group, as ChartRadial takes them. An entry's `label` is the
   * group's `z`, not its shown label.
   */
  colors?: { label: string; color: Color | string }[];
  /**
   * Names the chart in its label row (ChartLabel). The caption reports the hovered group, else
   * `caption`, else the frame on show.
   */
  label?: string;
  caption?: string;
  /** Columns: label at most every Nth column; the axis thins further when labels collide. */
  labelEvery?: number;
  /** Columns: the plot's height in px. */
  height?: number;
  /** Bars: the ranked rows scroll past this many, with `Other` pinned below them. */
  visibleRows?: number;
  /**
   * Bars: what a full track stands for. `largest` (the default): the largest real group fills it.
   * `total`: the track is 100% of the frame, so each bar is its share.
   */
  barScale?: BreakdownBarScale;
  /** The pie's time strip, shown once the rows hold two frames or more. */
  showBrush?: boolean;
  showTooltip?: boolean;
  timezone?: "local" | "utc";
  /** Frames at or after this instant are still filling and read "(so far)". */
  incompleteFrom?: Date;
  pendingRanges?: { start: Date; end: Date }[];
  isPlaying?: boolean;
  /** The frame on show, as an ISO string. */
  currentIso?: string;
  syncKey?: string | false;
  annotations?: ChartAnnotationItem<Date | string>[];
  onannotationselect?: (annotations: ChartAnnotationItem<Date | string>[]) => void;
};

export type LineProps = {
  class?: string;
  curve?: ChartCurve;
  stacked?: boolean;
  colors?: { label: string; color: Color | string }[];
};

export type TrendsProps = {
  class?: string;
  //  curve?: "linear" | "smooth" | "step";
  curve?: "smooth";
  stacked?: boolean;
  colors?: { label: string; color: Color | string }[];
};

export type ColumnProps = {
  class?: string;
  padding?: number;
  stacked?: boolean;
  colors?: { label: string; color: Color | string }[];
};

export type AreaProps = {
  class?: string;
  curve?: ChartCurve;
  gradient?: boolean;
  stacked?: boolean;
  colors?: { label: string; color: Color | string }[];
};

export type AnnotationProps = {
  annotations?: ChartAnnotationItem<Date | string>[];
  color?: Color;
  onannotationselect?: (annotations: ChartAnnotationItem<Date | string>[]) => void;
};

export type TimeSeriesDataSeries = { x: Date; y: number; z: string };

export type TimeSeriesControlsProps = {
  timestampIndex?: number;
  isPlaying?: boolean;
  uniqueTimestamps?: string[];
  annotations?: ChartAnnotationItem<Date | string>[];
  syncKey?: string;
  playbackRate?: number;
  maxVisibleFrames?: number;
};

export type ChartTimePreset = {
  value: string;
  label: string;
};

export type ChartTimeRange = {
  startAt: Date;
  endAt: Date;
};

export type ChartTimeRangeStateOptions = {
  presets: ChartTimePreset[];
  defaultPreset: ChartTimePreset;
  initialPreset?: ChartTimePreset;
  initialRange: ChartTimeRange;
  resolvePreset: (preset: ChartTimePreset) => ChartTimeRange;
};

export type ChartTimeRangeConfiguration = {
  presets: ChartTimePreset[];
  defaultPreset: ChartTimePreset;
  selectedPreset?: ChartTimePreset;
  range: ChartTimeRange;
};

export type ChartTimeRangePickerProps = {
  isOpen?: boolean;
  onopen?: () => void;
  startAt: Date;
  endAt: Date;
  label: string;
  isCustom: boolean;
  timezone?: string;
  presets: ChartTimePreset[];
  /** The value of the preset the chart or page returns to by default, marked in the menu. */
  defaultValue?: string;
  onpreset: (preset: ChartTimePreset) => void;
  oncustom: (start: Date, end: Date) => void;
  /**
   * The button's and its menu rows' size, as a Button's: small beside a small search or Filter
   * button in a dense header. The custom range form keeps its fields' own size. Default is
   * `"medium"`
   */
  size?: "small" | "medium" | "large";
  /**
   * Whether a custom range takes times of day. Without them its range is whole days, a From and a
   * To date: `oncustom` gets the From day's midnight and the midnight after the To day, in
   * `timezone`, and the form opens on the days `startAt` and `endAt` cover. Default is `true`
   */
  hasTime?: boolean;
  /**
   * The latest day a custom range may reach, read in `timezone`, such as today on a page of past
   * data: its calendars show the later days disabled, and a later day typed in is refused under its
   * field as it is typed, with Apply off until it is fixed.
   */
  max?: Date;
};

export type RadarChartProps = {
  data?: { x: string; y: number; z: string }[];
  timeSeriesData?: TimeSeriesDataSeries[];
  showBrush?: boolean;
  showTooltip?: boolean;
  colors?: { label: string; color: Color | string }[];
  units?: string | null;
  /**
   * Names the chart in its label row (ChartLabel) in place of the summary line. The caption reports
   * the hovered axis, else `caption`, else the frame on show.
   */
  label?: string;
  caption?: string;
  curve?: ChartCurve;
  rings?: number;
  currentIso?: string;
  syncKey?: string | false;
  annotations?: ChartAnnotationItem<Date | string>[];
  onannotationselect?: (annotations: ChartAnnotationItem<Date | string>[]) => void;
};

export type SunburstNode = {
  name: string;
  value?: number;
  children?: SunburstNode[];
};

export type SunburstChartProps = {
  data?: SunburstNode;
  timeSeriesData?: TimeSeriesDataSeries[];
  showBrush?: boolean;
  colors?: { label: string; color: Color | string }[];
  showTooltip?: boolean;
  units?: string | null;
  width?: number;
  height?: number;
  innerRadius?: number;
  onclick?: (node: any) => void;
  currentIso?: string;
  syncKey?: string | false;
  annotations?: ChartAnnotationItem<Date | string>[];
  onannotationselect?: (annotations: ChartAnnotationItem<Date | string>[]) => void;
};

/**
 * A single value-classification operator. Exactly one key per object — a discriminated union, not
 * an all-optional bag — so the type mirrors the runtime, where each rule carries one operator and
 * the first matching rule wins. Value widths match the platform's `MetricColorRuleMatch` (the shape
 * the app pipes straight into `rules`), so an API-sourced rule set stays assignable here.
 */
export type UptimeRuleMatch =
  | { equals: string | number | boolean }
  | { not_equals: string | number | boolean }
  | { gt: number }
  | { gte: number }
  | { lt: number }
  | { lte: number }
  | { between: [number, number] }
  | { in: (string | number)[] }
  | { not_in: (string | number)[] };

export type UptimeRule = { match: UptimeRuleMatch; color: Color | string };

export type ChartBrushUptimeBand = {
  id: string;
  label?: string;
  data: { x: Date; y: number | null; z?: string; empty?: boolean }[];
  /** First matching rule wins; author rules worst-first, as for ChartUptime. */
  rules?: UptimeRule[];
  /** Base color for intensity bands without value rules. */
  color?: Color | string;
  interval?: ChartBucketInterval | null;
};

/** A null value or empty: true is a missing observation, distinct from measured zero. */
export type UptimeChartDataPoint = { x: Date; y: number | null; z?: string; empty?: boolean };

export type UptimeChartProps = {
  motion?: ChartMotion;
  data: UptimeChartDataPoint[] | any[];
  x?: ChartChannel;
  y?: ChartChannel;
  z?: ChartChannel;
  /** Value classification rules; first match wins. When empty, renders an intensity ribbon. */
  rules?: UptimeRule[];
  /** Base color for the intensity ribbon (ignored when rules are provided). */
  color?: Color | string;
  units?: string | null;
  /** Names the chart in its label row, the one every chart shares (ChartLabel). */
  label?: string;
  /** A short line under the label: a unit, the range a value covers, a total. */
  caption?: string;
  showTooltip?: boolean;
  /**
   * Shares the hovered bucket with other charts on this timeline. Left unset inside a Card, the
   * strip follows the Card's charts; `false` keeps it to itself.
   */
  syncKey?: string | false;
  /**
   * `plot` lines the cells up under a cartesian plot in the same Card: each cell spans its bucket's
   * time on the plot's range, between the plot's gutters, and the date row is left to the plot's
   * axis.
   */
  align?: "strip" | "plot";
  timezone?: "local" | "utc";
  /** Controlled clock; omitted clocks update automatically at bucket boundaries. */
  currentTime?: Date;
  /** Cells ending after this instant show as So far; omitted, only the current bucket does. */
  incompleteFrom?: Date;
  pendingRanges?: { start: Date; end: Date }[];
  /**
   * The window the strip must cover, independent of which buckets carry data.
   *
   * Omitted, the strip spans its container using only the buckets present in `data`, so a range
   * whose data stops early stretches to fill the width and reads as full coverage. Supplied, every
   * bucket in the window is drawn: ones nothing reported on render as a counter-hatch, and ones
   * that have not happened yet render as an empty track.
   *
   * Requires a resolvable `interval`; without a bucket grid there is nothing to fill against and
   * the strip falls back to data-only.
   */
  range?: { start: Date; end: Date } | null;
  /**
   * The aggregation interval of the buckets. Used to compute exact bucket ends (click ranges, range
   * selection) — without it the trailing bucket's end is inferred from the first two buckets'
   * spacing, which is wrong for calendar-irregular months.
   */
  interval?: ChartBucketInterval | null;
  /** Which series to render; defaults to the first series in the data. */
  series?: string;
  /** Range_end is the exclusive end of the clicked cell's range (merged cells span several buckets). */
  oncellclick?: (date: Date, value: number | null, series: string, range_end?: Date) => void;
  class?: string;
  cellGap?: number;
};

/** `y: null` is a gap (no measurement): it contributes nothing to its cell's total. */
export type CalendarChartDataSeries = { x: Date; y: number | null; z: string };

export type CalendarChartProps = {
  data: CalendarChartDataSeries[] | any[];
  x?: ChartChannel;
  y?: ChartChannel;
  z?: ChartChannel;
  colors?: { label: string; color: Color | string }[];
  color?: Color;
  view?: "year" | "month" | "week";
  units?: string;
  /** Names the chart in its label row, the one every chart shares (ChartLabel). */
  label?: string;
  /** A short line under the label: a unit, the range a value covers, a total. */
  caption?: string;
  showTooltip?: boolean;
  timezone?: "local" | "utc";
  weekStart?: 0 | 1;
  /** Controlled clock; omitted clocks update automatically at UTC day or hour boundaries. */
  currentTime?: Date;
  /** Cells ending after this instant show as So far; omitted, only the current day or hour does. */
  incompleteFrom?: Date;
  pendingRanges?: { start: Date; end: Date }[];
  series?: string;
  /** Range_end is the exclusive end of the clicked cell's bucket (hour in week view, day otherwise). */
  oncellclick?: (date: Date, value: number | null, series: string, range_end?: Date) => void;
  class?: string;
  cellSize?: number;
  cellGap?: number;
  fit?: boolean;
  annotations?: ChartAnnotationItem<Date>[];
  onannotationselect?: (annotations: ChartAnnotationItem<Date>[]) => void;
};
