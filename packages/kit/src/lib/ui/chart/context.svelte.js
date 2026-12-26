import { getContext, setContext, untrack } from "svelte";

/**
 * @typedef {{
 *   id: string;
 *   annotations: import("./chart.d.ts").ChartAnnotationItem<Date | string>[];
 *   color: import("#lib/utils/types.d.ts").Color;
 *   badge?: (
 *     annotations: import("./chart.d.ts").ChartAnnotationItem<Date | string>[]
 *   ) => string | undefined;
 *   badgeIcon?: import("svelte").Component;
 *   onannotationselect?: (
 *     annotations: import("./chart.d.ts").ChartAnnotationItem<Date | string>[]
 *   ) => void;
 * }} AnnotationGroup
 */

/**
 * What a cartesian mark reports upward.
 *
 * `extent` is the mark's OWN measurement, not something the container recomputes: only the mark
 * knows whether it stacked, and measuring raw values would clip every stack.
 *
 * @typedef {{
 *   id: string;
 *   type: string;
 *   readonly series: import("./channels.js").ChartSeries[];
 *   readonly extent: [number, number] | null;
 *   readonly downsampled: boolean;
 *   readonly interval?: import("./chart.d.ts").ChartBucketInterval | null;
 *   readonly lanes?: number;
 *   readonly axis?: "left" | "right";
 * }} ChartMarkEntry
 */

/**
 * The range a `<ChartUncertainty>` draws, so the tooltip reports the same range the chart shows.
 * `label` names the projection it belongs to; without one it belongs to the chart's only
 * projection.
 *
 * @typedef {{
 *   id: string;
 *   readonly label: string | undefined;
 *   readonly rows: {
 *     x: Date;
 *     expected?: number | null;
 *     lo: number | null;
 *     hi: number | null;
 *     projected?: boolean;
 *   }[];
 * }} ChartBandEntry
 */

/** @typedef {import("svelte").ComponentProps<typeof import("../marker/Marker.svelte").default>} MarkerProps */

/**
 * A reading a `<ChartMarker>` marks. The container draws it with Kit's Marker over the plot, the
 * way it draws annotation badges, so every shape and look the Marker has works on a chart.
 *
 * @typedef {{
 *   id: string;
 *   readonly x: Date;
 *   readonly y: number;
 *   readonly axis: "left" | "right";
 *   readonly shape: NonNullable<MarkerProps["shape"]>;
 *   readonly variant: NonNullable<MarkerProps["variant"]>;
 *   readonly size: NonNullable<MarkerProps["size"]>;
 *   readonly color: import("#lib/utils/types.d.ts").SeriesColor;
 *   readonly animation?: MarkerProps["animation"];
 *   readonly label?: string;
 * }} ChartMarkerEntry
 */

/**
 * One series' reading at the hovered instant. `derivedFrom` names the series this was computed
 * from, so a fitted trend folds into that series' tooltip row rather than listing as its own.
 *
 * @typedef {{
 *   key: string;
 *   color: import("#lib/utils/types.d.ts").SeriesColor;
 *   point: import("./channels.js").ChartPoint;
 *   inProgress?: boolean;
 *   projection?: import("./channels.js").ChartPoint | null;
 *   warn?: boolean;
 *   verdict?: import("./trendVerdict.js").TrendVerdict | null;
 *   derivedFrom?: string;
 * }} ChartHoverPoint
 */

/**
 * Domain configuration for the y axis. It lives on the CONTAINER because marks depend on it and a
 * chart may render with no axis at all; `<ChartAxisY>` keeps presentation.
 *
 * @typedef {{
 *   mode?: import("./yDomain.js").YAxisMode;
 *   min?: number | null;
 *   max?: number | null;
 *   ticks?: number;
 *   format?: (value: number) => string;
 * }} ChartAxisConfig
 */

/**
 * What a mark, axis, or tooltip sees.
 *
 * Place marks through `xAt`/`xEdges`, never `xScale(time)` directly: every mark for a bucket shares
 * one anchor, and that is what keeps a line overlay sitting on its columns. On a band scale they
 * are the only placement: a point's `x` is its category's position (see `toBandChannel`), which
 * `xAt` and `xEdges` read back as that category's slot, and `categories` names each position.
 *
 * @typedef {{
 *   readonly width: number;
 *   readonly height: number;
 *   readonly padding: { top: number; right: number; bottom: number; left: number };
 *   readonly xScaleType: "time" | "band";
 *   readonly categories: string[];
 *   readonly xScale: import("d3-scale").ScaleTime<number, number>;
 *   readonly yScale: import("d3-scale").ScaleLinear<number, number>;
 *   readonly yDomain: [number, number];
 *   readonly yConfig: ChartAxisConfig;
 *   readonly yTicks: number;
 *   readonly yRightScale: import("d3-scale").ScaleLinear<number, number>;
 *   readonly yRightDomain: [number, number];
 *   readonly yRightTicks: number[];
 *   readonly yRightConfig: ChartAxisConfig;
 *   readonly times: Date[];
 *   readonly interval: import("./chart.d.ts").ChartBucketInterval | null;
 *   readonly bucketCalendar: import("./buckets.js").ChartBucketCalendar;
 *   readonly timezone: string;
 *   readonly motion: import("./chart.d.ts").ChartMotion;
 *   readonly seriesOrder: import("./chart.d.ts").ChartSeriesOrder;
 *   readonly hoverX: number | null;
 *   readonly hoverLabelWidth: number;
 *   readonly hoverLabelX: number;
 *   readonly hoverTime: Date | null;
 *   readonly hoverPoints: ChartHoverPoint[];
 *   readonly clipId: string;
 *   readonly peeking: boolean;
 *   readonly defaults: {
 *     data: any[];
 *     x: import("./channels.js").Channel;
 *     z?: import("./channels.js").Channel;
 *     categoryIndex: Map<string, number> | null;
 *   };
 *   annotationGroups: AnnotationGroup[];
 *   colorFor: (key: string) => import("#lib/utils/types.d.ts").SeriesColor;
 *   pointAt: (
 *     points: import("./channels.js").ChartPoint[]
 *   ) => import("./channels.js").ChartPoint | null;
 *   isPending: (point: import("./channels.js").ChartPoint) => boolean;
 *   xAt: (time: Date) => number;
 *   xEdges: (time: Date) => [number, number];
 *   registerMark: (entry: ChartMarkEntry) => () => void;
 *   registerBand: (entry: ChartBandEntry) => () => void;
 *   registerMarker: (entry: ChartMarkerEntry) => () => void;
 *   laneFor: (id: string) => { offset: number; total: number };
 *   declareFormat: (format: (value: number) => string) => () => void;
 *   reportYLabelWidth: (side: "left" | "right", width: number) => void;
 *   xLabelLeftRoom: number;
 *   bandLeftInset: number;
 *   reportBandFirstLabelWidth: (width: number) => void;
 * }} ChartContext
 */

const CHART_CONTEXT_KEY = Symbol("tglow-chart-cartesian");

/** @param {ChartContext} ctx */
export function setChartContext(ctx) {
  setContext(CHART_CONTEXT_KEY, ctx);
  return ctx;
}

/** @returns {ChartContext} */
export function getChartContext() {
  /** @type {ChartContext | undefined} */
  const ctx = getContext(CHART_CONTEXT_KEY);

  if (!ctx) throw new Error("Cartesian marks must be rendered inside <ChartCartesian>.");

  return ctx;
}

/**
 * The registry every family uses: cartesian marks, arcs, calendar cells and gantt spans.
 *
 * The container owns the `$state` array and passes it in so `T` infers from the call site. Entries
 * are held by identity and read through getters, so a mark registers once on mount and its data
 * stays live rather than re-registering on every update.
 *
 * @template {{ id: string }} T
 * @param {T[]} entries
 * @returns {{ register: (entry: T) => () => void }}
 */
export function createEntryRegistry(entries) {
  return {
    register(entry) {
      // Untracked because marks register from inside an `$effect`, and `push` READS `entries.length`
      // on its way to writing. Tracked, that effect would subscribe to the very array it is mutating
      // and re-run until Svelte aborts it with `effect_update_depth_exceeded`.
      untrack(() => entries.push(entry));

      return () =>
        untrack(() => {
          // Matched on `id`, not by reference: `$state` stores a PROXY of the pushed object, so
          // `indexOf(entry)` compares the raw object against its proxy, never matches, and leaks the
          // entry forever — Svelte flags that as `state_proxy_equality_mismatch`.
          const index = entries.findIndex((candidate) => candidate.id === entry.id);

          if (index >= 0) entries.splice(index, 1);
        });
    }
  };
}
