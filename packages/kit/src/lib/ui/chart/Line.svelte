<script lang="ts">
  import { STROKE_COLORS } from "#lib/utils/colors.js";
  import type { SeriesColor } from "#lib/utils/types.d.ts";
  import { defaultSeriesLabel, resolveChannels, resolveMark } from "./channels.js";
  import type { Channel, ChartPoint, ChartSeries, ChartStackedSeries } from "./channels.js";
  import { getChartContext } from "./context.svelte.js";
  import { createCurveGeometry } from "./curveGeometry.js";
  import { getPendingSegments } from "./progress.js";
  import SoFarRegion from "./SoFarRegion.svelte";

  type Props = {
    data?: any[];
    x?: Channel;
    y: Channel;
    z?: Channel;
    label?: string;
    color?: SeriesColor | string | Record<string, string>;
    curve?: "linear" | "smooth" | "step";
    dashed?: boolean;
    /** Round dots instead of a solid line, for a reading that is sparser or softer than a dash. */
    dotted?: boolean;
    strokeWidth?: number;
    stack?: boolean;
    maxSeries?: number;
    otherLabel?: string;
    /** Plots against the right-hand y axis, which the chart adds for a second unit. */
    axis?: "left" | "right";
  };

  let {
    data,
    x,
    y,
    z,
    label,
    color,
    curve = "smooth",
    dashed = false,
    dotted = false,
    strokeWidth = 2,
    stack = false,
    maxSeries,
    otherLabel,
    axis = "left"
  }: Props = $props();

  const ctx = getChartContext();

  let dash = $derived.by((): { array: string | null; cap: "round" | null } => {
    if (dashed) return { array: "4 3", cap: null };
    if (dotted) return { array: "0.1 6", cap: "round" };

    return { array: null, cap: null };
  });
  let y_scale = $derived(axis === "right" ? ctx.yRightScale : ctx.yScale);
  const id = $props.id();

  let channels = $derived(resolveChannels({ data, x, z, defaults: ctx.defaults }));

  let resolved = $derived(
    resolveMark({
      data: channels.data,
      x: channels.x,
      y,
      z: channels.z,
      label: label ?? defaultSeriesLabel(y),
      color,
      stack,
      maxSeries,
      otherLabel,
      seriesOrder: ctx.seriesOrder,
      downsample: channels.downsample
    })
  );

  /**
   * A stacked line is drawn at the OUTER edge of its band. Which edge that is depends on sign:
   * positives grow upward into `y1`, negatives downward into `y0`, and always reading `y1` parks a
   * negative series' line on zero.
   */
  let drawn = $derived(
    resolved.stacked
      ? resolved.stacked.map((one) => ({
          key: one.key,
          points: one.points.map((point) => {
            let y: number | null = point.y1;

            if (point.y === null) y = null;
            else if (point.y < 0) y = point.y0;

            return { ...point, y };
          })
        }))
      : resolved.series
  );

  const entry = {
    get axis() {
      return axis;
    },
    id,
    type: "line",
    get series() {
      return resolved.series;
    },
    get extent() {
      return resolved.extent;
    },
    get downsampled() {
      return resolved.downsampled;
    },
    get interval() {
      return resolved.interval;
    }
  };

  // Registered for SCALE derivation only: the container needs to know this mark's extent. Draw
  // order is markup order, because each mark renders its own <g> exactly where it was declared.
  $effect(() => ctx.registerMark(entry));

  /**
   * Points with a gap on BOTH sides. A path needs two defined points to draw a segment, so a lone
   * reading between two gaps is invisible without a dot of its own.
   */
  function isolatedPoints(one: { points: ChartPoint[] }) {
    return one.points.flatMap((point, index) => {
      if (point.y === null || ctx.isPending(point)) return [];
      if (one.points[index - 1]?.y != null) return [];
      if (one.points[index + 1]?.y != null) return [];

      return [{ key: `${point.x.getTime()}-${index}`, x: ctx.xAt(point.x), y: y_scale(point.y) }];
    });
  }

  // Readings at least this far apart are each drawn as a dot.
  const POINT_DOT_MIN_GAP_PX = 24;

  /**
   * Every reading of a sparse line between buckets, as a dot. The crosshair snaps to readings, and
   * an axis labelled at round times no longer marks where they are, so the dots do; a dense line
   * stays a line, and a bucket line steps bucket by bucket.
   */
  function sparsePoints(one: { points: ChartPoint[] }) {
    if (ctx.interval || ctx.xScaleType === "band") return [];

    const points = one.points.flatMap((point, index) =>
      point.y === null || ctx.isPending(point)
        ? []
        : [{ key: `${point.x.getTime()}-${index}`, x: ctx.xAt(point.x), y: y_scale(point.y) }]
    );

    for (let index = 1; index < points.length; index++) {
      if (points[index].x - points[index - 1].x < POINT_DOT_MIN_GAP_PX) return [];
    }

    return points;
  }

  /** A sparse line's dots, or else the readings a gap strands. */
  function dottedPoints(one: { points: ChartPoint[] }) {
    const sparse = sparsePoints(one);

    return sparse.length ? sparse : isolatedPoints(one);
  }

  let geometry = $derived(
    new Map(
      drawn.map((one) => [
        one.key,
        createCurveGeometry({
          points: one.points,
          x: (point) => ctx.xAt(point.x),
          y: (point) => (point.y === null ? null : y_scale(point.y)),
          curve
        })
      ])
    )
  );

  /**
   * The dot that rides the line at the hovered instant. Resolved through `ctx.pointAt` so a SYNCED
   * peer, which has no local pointer, snaps by the same rule.
   */
  function hoverDot(one: { key: string; points: ChartPoint[] }) {
    const point = ctx.pointAt(one.points);

    if (!point || point.y === null || ctx.hoverX === null) return null;

    const y = geometry.get(one.key)?.yAt(ctx.hoverX);

    return y == null ? null : { x: ctx.hoverX, y };
  }

  function pathFor(one: { key: string }) {
    return geometry.get(one.key)?.edge ?? "";
  }

  function pendingRanges(one: ChartSeries | ChartStackedSeries) {
    return getPendingSegments(one.points, ctx.isPending).map((range) => ({
      start: ctx.xEdges(range.start)[0],
      end: ctx.xEdges(range.end)[1]
    }));
  }
</script>

<g clip-path="url(#{ctx.clipId})">
  {#each drawn as one, series_index (one.key)}
    {@const region_id = `line-so-far-${id}-${series_index}`}
    {@const ranges = pendingRanges(one)}
    <defs><SoFarRegion id={region_id} {ranges} width={ctx.width} height={ctx.height} /></defs>
    {const color = $derived(ctx.colorFor(one.key))}
    <path
      class="fill-none {STROKE_COLORS[color]}"
      stroke-width={strokeWidth}
      opacity={ctx.hoverTime ? 0.55 : 1}
      stroke-dasharray={dash.array}
      stroke-linecap={dash.cap}
      d={pathFor(one)}
      mask={ranges.length ? `url(#${region_id}-complete)` : undefined}
    ></path>
    {#if ctx.hoverX !== null}
      <defs>
        <linearGradient
          id={`line-focus-${id}-${series_index}`}
          gradientUnits="userSpaceOnUse"
          x1={ctx.hoverX - 64}
          x2={ctx.hoverX + 64}
        >
          <stop offset="0" stop-color="white" stop-opacity="0" /><stop
            offset="0.5"
            stop-color="white"
          /><stop offset="1" stop-color="white" stop-opacity="0" />
        </linearGradient>
        <mask
          id={`line-focus-mask-${id}-${series_index}`}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width={ctx.width}
          height={ctx.height}
          ><rect
            width={ctx.width}
            height={ctx.height}
            fill={`url(#line-focus-${id}-${series_index})`}
          /></mask
        >
      </defs>
      <g mask={ranges.length ? `url(#${region_id}-complete)` : undefined}>
        <path
          d={pathFor(one)}
          class="fill-none {STROKE_COLORS[color]}"
          stroke-width={strokeWidth}
          stroke-dasharray={dash.array}
          stroke-linecap={dash.cap}
          mask={`url(#line-focus-mask-${id}-${series_index})`}
        />
      </g>
    {/if}
    {#if ranges.length}
      <path
        d={pathFor(one)}
        fill="none"
        class="stroke-gray-700"
        stroke-width={strokeWidth}
        stroke-dasharray="3 4"
        clip-path={`url(#${region_id}-pending)`}
        data-so-far="line"
      />
    {/if}
    {#each one.points as point, index (`${point.x.getTime()}-${index}`)}
      {#if point.y !== null && ctx.isPending(point)}
        <circle
          cx={ctx.xAt(point.x)}
          cy={y_scale(point.y)}
          r="4.5"
          class="fill-background-100 stroke-2 {STROKE_COLORS[color]}"
          data-so-far="point"
        />
      {/if}
    {/each}

    {#each dottedPoints(one) as point (point.key)}
      <circle
        class="fill-background-100 stroke-2 {STROKE_COLORS[ctx.colorFor(one.key)]}"
        cx={point.x}
        cy={point.y}
        r="2.5"
      />
    {/each}

    {#if ctx.hoverTime}
      {const dot = $derived(hoverDot(one))}
      {#if dot}
        <circle
          class="fill-background-100 stroke-2 {STROKE_COLORS[color]}"
          cx={dot.x}
          cy={dot.y}
          r="4"
        />
      {/if}
    {/if}
  {/each}
</g>
