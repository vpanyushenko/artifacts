<script lang="ts">
  import { FILL_COLORS, readSeriesColorValue, STROKE_COLORS } from "#lib/utils/colors.js";
  import type { SeriesColor } from "#lib/utils/types.d.ts";
  import { area, curveLinear, curveMonotoneX, curveStep, line } from "d3-shape";
  import type { Area } from "d3-shape";
  import { getChartContext } from "./context.svelte.js";

  /**
   * A series drawn solid up to `boundary` and projected beyond it.
   *
   * One mark rather than a line variant and an area variant: which shape is drawn is a rendering
   * choice, while everything that makes a projection correct -- where the two halves split, that they
   * share a vertex, that the extent covers the band -- is identical either way and should not be
   * maintained twice.
   */
  type Props = {
    data: {
      x: Date;
      y: number | null;
      projected?: boolean;
      lo?: number | null;
      hi?: number | null;
    }[];
    boundary: Date;
    shape?: "line" | "area";
    treatment?: "dashed" | "dotted" | "fade";
    color?: SeriesColor;
    curve?: "linear" | "smooth" | "step";
    label?: string;
    warn?: boolean;
    /** Plots against the right-hand y axis, which the chart adds for a second unit. */
    axis?: "left" | "right";
  };

  let {
    data,
    boundary,
    shape = "line",
    treatment = "dashed",
    color,
    curve = "smooth",
    label = "series",
    warn = false,
    axis = "left"
  }: Props = $props();

  const ctx = getChartContext();
  let y_scale = $derived(axis === "right" ? ctx.yRightScale : ctx.yScale);
  let y_domain = $derived(axis === "right" ? ctx.yRightDomain : ctx.yDomain);
  const id = $props.id();

  let resolved_color = $derived(color ?? ctx.colorFor(label));
  let curve_fn = $derived.by(() => {
    let curve_factory = curveMonotoneX;

    if (curve === "linear") curve_factory = curveLinear;
    else if (curve === "step") curve_factory = curveStep;

    return curve_factory;
  });

  let points = $derived(
    data.map((one) => ({
      x: one.x,
      y: Number.isFinite(one.y) ? one.y : null,
      row: one,
      projected: one.projected,
      lo: one.lo,
      hi: one.hi
    }))
  );

  const entry = {
    get axis() {
      return axis;
    },
    id,
    type: "projection",
    get series() {
      // The pinned colour rides the registration, or the tooltip's swatch and chip stripes get an
      // auto-assigned slot while the mark itself draws the pin.
      return [{ key: label, points, warn, color }];
    },
    get extent() {
      let lo = Infinity;
      let hi = -Infinity;

      for (const point of points) {
        if (point.y === null) continue;

        // The band is part of the mark's extent. Fitted to the line alone, a domain clips the top
        // of the projection exactly where it is widest.
        lo = Math.min(lo, point.y, point.lo ?? point.y);
        hi = Math.max(hi, point.y, point.hi ?? point.y);
      }

      return Number.isFinite(lo) ? ([lo, hi] as [number, number]) : null;
    },
    get downsampled() {
      return false;
    }
  };

  $effect(() => ctx.registerMark(entry));

  let boundary_ms = $derived(boundary.getTime());
  let split_at = $derived(points.filter((one) => one.x.getTime() <= boundary_ms).length);

  let measured = $derived(points.slice(0, split_at));
  // Starts one point EARLY so the two halves share a vertex. Splitting on the timestamp alone
  // leaves a gap wherever no bucket lands on the boundary, which coarse display buckets guarantee:
  // the data stops on Mar 8 and the buckets are Mar 1 and Apr 1.
  let projected = $derived(points.slice(Math.max(0, split_at - 1)));

  let baseline = $derived(y_scale(Math.max(0, y_domain[0])));

  const stroke_generator = line().defined((point: any) => point.y !== null);

  function strokePath(segment: any[]) {
    return stroke_generator
      .x((point: any) => ctx.xAt(point.x))
      .y((point: any) => y_scale(point.y ?? 0))
      .curve(curve_fn)(segment);
  }

  let fill_generator = $derived.by(() => {
    const generate: Area<any> = area();

    return generate
      .defined((one) => one.y !== null)
      .x((one) => ctx.xAt(one.x))
      .y0(() => baseline)
      .y1((one) => y_scale(one.y ?? 0))
      .curve(curve_fn);
  });

  /**
   * The projected fill stops at the LOW bound rather than at the expected line, so it never sits
   * underneath the uncertainty band. Overlapping them tints everything below the line twice, which
   * makes a symmetric interval look lopsided.
   */
  let floor_generator = $derived.by(() => {
    const generate: Area<any> = area();

    return generate
      .defined((one) => one.y !== null)
      .x((one) => ctx.xAt(one.x))
      .y0(() => baseline)
      .y1((one) => y_scale(one.lo ?? one.y ?? 0))
      .curve(curve_fn);
  });

  let hatch_id = $derived(`projection-hatch-${id}`);
  let gradient_id = $derived(`projection-fade-${id}`);

  // The stops read the palette variable directly. A `stroke-*` utility sets `stroke`, not `color`,
  // so `currentColor` inside a gradient or pattern resolves to the inherited text colour instead.
  let stop_color = $derived(readSeriesColorValue(resolved_color));
</script>

<defs>
  <linearGradient id={gradient_id} x1="0" x2="1" y1="0" y2="0">
    <stop offset="0%" stop-color={stop_color} stop-opacity="0.9" />
    <stop offset="100%" stop-color={stop_color} stop-opacity="0.08" />
  </linearGradient>
  <pattern
    id={hatch_id}
    width="7"
    height="7"
    patternUnits="userSpaceOnUse"
    patternTransform="rotate(45)"
  >
    <line
      x1="0"
      y1="0"
      x2="0"
      y2="7"
      class={STROKE_COLORS[resolved_color]}
      stroke-width="3"
      opacity="0.55"
    />
  </pattern>
</defs>

<g clip-path="url(#{ctx.clipId})">
  {#if shape === "area"}
    <path class={FILL_COLORS[resolved_color]} opacity="0.22" d={fill_generator(measured)}></path>
    {#if projected.length > 1}
      <path fill="url(#{hatch_id})" d={floor_generator(projected)}></path>
    {/if}
  {/if}

  <path class="fill-none stroke-2 {STROKE_COLORS[resolved_color]}" d={strokePath(measured)}></path>

  {#if projected.length > 1}
    {#if treatment === "dashed"}
      <!-- Full strength: the DASH says projected, so dimming it as well only costs legibility, and
           a half-opacity stroke on a dark background is barely there. -->
      <path
        class="fill-none stroke-2 {STROKE_COLORS[resolved_color]}"
        stroke-dasharray="5 4"
        d={strokePath(projected)}
      ></path>
    {:else if treatment === "dotted"}
      <path
        class="fill-none stroke-2 {STROKE_COLORS[resolved_color]}"
        stroke-dasharray="0.1 6"
        stroke-linecap="round"
        d={strokePath(projected)}
      ></path>
    {:else}
      <path fill="none" stroke="url(#{gradient_id})" stroke-width="2" d={strokePath(projected)}
      ></path>
    {/if}
  {/if}
</g>
