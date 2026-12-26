<script lang="ts">
  import { FILL_COLORS, readSeriesColorValue, STROKE_COLORS } from "#lib/utils/colors.js";
  import type { SeriesColor } from "#lib/utils/types.d.ts";
  import { area, curveLinear, curveMonotoneX, curveStep, line } from "d3-shape";
  import type { Area as AreaGenerator, Line as LineGenerator } from "d3-shape";
  import { defaultSeriesLabel, resolveChannels, resolveMark } from "./channels.js";
  import type { Channel, ChartPoint, ChartSeries, ChartStackedSeries } from "./channels.js";
  import { getChartContext } from "./context.svelte.js";
  import { createCurveGeometry } from "./curveGeometry.js";
  import { getPendingSegments } from "./progress.js";
  import SoFarPattern from "./SoFarPattern.svelte";
  import SoFarRegion from "./SoFarRegion.svelte";

  type Props = {
    data?: any[];
    x?: Channel;
    y: Channel;
    z?: Channel;
    label?: string;
    color?: SeriesColor | string | Record<string, string>;
    curve?: "linear" | "smooth" | "step";
    opacity?: number;
    gradient?: boolean;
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
    opacity = 0.18,
    gradient = false,
    stack = false,
    maxSeries,
    otherLabel,
    axis = "left"
  }: Props = $props();

  const ctx = getChartContext();
  let y_scale = $derived(axis === "right" ? ctx.yRightScale : ctx.yScale);
  let y_domain = $derived(axis === "right" ? ctx.yRightDomain : ctx.yDomain);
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

  const entry = {
    get axis() {
      return axis;
    },
    id,
    type: "area",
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

  $effect(() => ctx.registerMark(entry));

  let curve_fn = $derived.by(() => {
    let curve_factory = curveMonotoneX;

    if (curve === "linear") curve_factory = curveLinear;
    else if (curve === "step") curve_factory = curveStep;

    return curve_factory;
  });

  // Zero, unless the domain excludes it. A `tight` axis over 800-900ms has no zero to sit on, so
  // the fill falls back to the bottom of the plot rather than to an off-domain baseline that would
  // put the whole shape outside the clip.
  let baseline_y = $derived.by(() => {
    const [lo, hi] = y_domain;

    return y_scale(Math.min(Math.max(0, lo), hi));
  });

  /**
   * The pixel row this series is DRAWN at: the outer edge of its band when stacked, its own value
   * otherwise. A negative band's outer edge is `y0`, the same sign rule `<ChartLine>` follows.
   */
  function drawnY(point: any) {
    if (!stack || !("y1" in point)) return y_scale(point.y ?? 0);

    return y_scale((point.y ?? 0) < 0 ? point.y0 : point.y1);
  }

  /**
   * Points with a gap on both sides, which an area path cannot draw at all — see `<ChartLine>`,
   * where the same one-reading-between-two-gaps series renders as nothing.
   */
  function isolatedPoints(one: { points: any[] }) {
    return one.points.flatMap((point, index) => {
      if (point.y === null || ctx.isPending(point)) return [];
      if (one.points[index - 1]?.y != null) return [];
      if (one.points[index + 1]?.y != null) return [];

      return [{ key: `${point.x.getTime()}-${index}`, x: ctx.xAt(point.x), y: drawnY(point) }];
    });
  }

  let geometry = $derived(
    new Map(
      (resolved.stacked ?? resolved.series).map((one) => [
        one.key,
        createCurveGeometry({
          points: one.points,
          x: (point) => ctx.xAt(point.x),
          y: (point) => (point.y === null ? null : drawnY(point)),
          curve
        })
      ])
    )
  );
  /**
   * The dot riding the area's top edge at the hovered instant, so a synced peer shows WHERE the
   * crosshair crosses rather than only that it does.
   */
  function hoverDot(one: { key: string; points: any[] }) {
    const point = ctx.pointAt(one.points);

    if (!point || point.y === null || ctx.hoverX === null) return null;

    const y = geometry.get(one.key)?.yAt(ctx.hoverX);

    return y == null ? null : { x: ctx.hoverX, y };
  }

  /**
   * Stacked areas ride their own band; unstacked ones sit on the baseline. Both go through one
   * generator so the curve, the gap handling, and the anchor stay identical between them.
   */
  function pathFor(one: ChartSeries | ChartStackedSeries) {
    const generator: AreaGenerator<any> = area();

    return generator
      .defined((point) => point.y !== null)
      .x((point) => ctx.xAt(point.x))
      .y0((point) => (stack ? y_scale(point.y0) : baseline_y))
      .y1((point) => (stack ? y_scale(point.y1) : y_scale(point.y ?? 0)))
      .curve(curve_fn)(one.points);
  }

  function pendingRanges(one: ChartSeries | ChartStackedSeries) {
    return getPendingSegments(one.points, ctx.isPending).map((range) => ({
      start: ctx.xEdges(range.start)[0],
      end: ctx.xEdges(range.end)[1]
    }));
  }

  function edgeFor(one: ChartSeries | ChartStackedSeries) {
    const generator: LineGenerator<ChartPoint> = line();

    return generator
      .defined((point) => point.y !== null)
      .x((point) => ctx.xAt(point.x))
      .y(drawnY)
      .curve(curve_fn)(one.points);
  }
</script>

<defs><SoFarPattern id="so-far-{id}" /></defs>
<g clip-path="url(#{ctx.clipId})">
  {#each resolved.stacked ?? resolved.series as one, series_index (one.key)}
    {@const region_id = `area-so-far-${id}-${series_index}`}
    {@const ranges = pendingRanges(one)}
    <defs><SoFarRegion id={region_id} {ranges} width={ctx.width} height={ctx.height} /></defs>
    {const color = $derived(ctx.colorFor(one.key))}
    <defs>
      <linearGradient id={`area-gradient-${id}-${series_index}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color={readSeriesColorValue(color)} />
        <stop offset="1" stop-color={readSeriesColorValue(color)} stop-opacity="0" />
      </linearGradient>
    </defs>
    <path
      class={gradient ? "" : FILL_COLORS[color]}
      fill={gradient ? `url(#area-gradient-${id}-${series_index})` : undefined}
      {opacity}
      d={pathFor(one)}
      mask={ranges.length ? `url(#${region_id}-complete)` : undefined}
    ></path>
    {#if ranges.length}
      <g clip-path={`url(#${region_id}-pending)`}>
        <path d={pathFor(one)} class={FILL_COLORS[color]} opacity={opacity * 0.5} />
        <path d={pathFor(one)} fill="url(#so-far-{id})" opacity="0.45" data-so-far="area" />
        <path
          d={edgeFor(one)}
          fill="none"
          class="stroke-gray-700"
          stroke-width="2"
          stroke-dasharray="3 4"
        />
      </g>
    {/if}
    {#each one.points as point, index (`${point.x.getTime()}-${index}`)}
      {#if point.y !== null && ctx.isPending(point)}
        <circle
          cx={ctx.xAt(point.x)}
          cy={drawnY(point)}
          r="4.5"
          class="fill-background-100 stroke-2 {STROKE_COLORS[color]}"
          data-so-far="point"
        />
      {/if}
    {/each}

    {#each isolatedPoints(one) as point (point.key)}
      <circle
        class="fill-background-100 stroke-2 {STROKE_COLORS[color]}"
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
