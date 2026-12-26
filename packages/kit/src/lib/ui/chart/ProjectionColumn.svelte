<script lang="ts">
  import { FILL_COLORS, STROKE_COLORS } from "#lib/utils/colors.js";
  import type { Color } from "#lib/utils/types.d.ts";
  import { getChartContext } from "./context.svelte.js";
  import type { DisplayBucket } from "./projection.js";
  import SoFarPattern from "./SoFarPattern.svelte";

  /**
   * Columns whose measured and projected halves are drawn as one bar.
   *
   * A bucket straddling the end of the data is the case this exists for: eight measured days of March
   * and twenty-three projected ones is ONE March bar, solid to the measured height and treated above
   * it. Drawn as a plain bar it would understate March by two thirds.
   */
  type Props = {
    buckets: DisplayBucket[];
    uncertainty?: { x: Date; expected: number; lo: number; hi: number; projected: boolean }[];
    color?: Color;
    treatment?: "dashed" | "fade";
    padding?: number;
    label?: string;
    warn?: boolean;
    /** Plots against the right-hand y axis, which the chart adds for a second unit. */
    axis?: "left" | "right";
  };

  let {
    buckets,
    uncertainty = [],
    color,
    treatment = "dashed",
    padding = 0.2,
    label = "series",
    warn = false,
    axis = "left"
  }: Props = $props();

  const ctx = getChartContext();
  let y_scale = $derived(axis === "right" ? ctx.yRightScale : ctx.yScale);
  let y_domain = $derived(axis === "right" ? ctx.yRightDomain : ctx.yDomain);
  const id = $props.id();

  let resolved_color = $derived(color ?? ctx.colorFor(label));

  // Intervals arrive as their own rows rather than on the bucket, because the bucket is built by the
  // projection and the interval by the uncertainty pass. Joined on the bucket start, which both key
  // off, so the tooltip can state a range without either side learning about the other.
  let interval_at = $derived(new Map(uncertainty.map((one) => [one.x.getTime(), one])));

  let points = $derived(
    buckets.map((one) => {
      const interval = interval_at.get(one.x.getTime());

      return {
        x: one.x,
        y: one.total,
        row: one,
        // The INTERVAL row decides this, not the bucket kind. A hybrid bucket is mostly forecast --
        // eight measured days of March against twenty-three projected ones -- so calling it measured
        // reports a projection with the authority of a reading, which is the whole thing the hollow
        // swatch exists to prevent.
        projected: interval?.projected ?? one.kind !== "measured",
        lo: interval?.lo,
        hi: interval?.hi
      };
    })
  );

  const entry = {
    get axis() {
      return axis;
    },
    id,
    type: "projection-column",
    get series() {
      // The straddling bucket registers BOTH truths: its measured pace, so the tooltip's
      // measured-wins rule can report "(so far)", and the fitted landing it is on course for.
      const measured_points = buckets
        .filter((one) => one.kind === "hybrid" && one.measured !== null)
        .map((one) => ({ x: one.x, y: one.measured, projected: false, row: one }));

      if (!measured_points.length) return [{ key: label, points, warn, color }];

      return [
        { key: label, points, warn, color },
        { key: label, points: measured_points, color }
      ];
    },
    get extent() {
      let hi = -Infinity;

      for (const point of points) {
        if (point.y !== null && point.y > hi) hi = point.y;
        // The range drawn above a projected bar is part of what this mark puts on screen. Left out,
        // the domain stops at the bar top, the region is clipped, and `findOverflow` cannot even
        // report that something is hidden because the extent never mentioned it.
        if (typeof point.hi === "number" && point.hi > hi) hi = point.hi;
      }

      return Number.isFinite(hi) ? ([0, hi] as [number, number]) : null;
    },
    get downsampled() {
      return false;
    },
    get lanes() {
      return 1;
    }
  };

  $effect(() => ctx.registerMark(entry));

  let baseline_y = $derived(y_scale(Math.max(0, y_domain[0])));

  let bars = $derived(
    buckets.flatMap((bucket) => {
      if (bucket.total === null) return [];

      const [edge_start, edge_end] = ctx.xEdges(bucket.x);
      const width = Math.max(1, (edge_end - edge_start) * (1 - padding));
      const left = ctx.xAt(bucket.x) - width / 2;

      const total_y = y_scale(bucket.total);
      // The split is at the MEASURED height, not at a fraction of the bar: what was actually
      // recorded is the honest part, and the projection is what sits on top of it.
      const split_y = y_scale(bucket.measured ?? 0);

      return [
        {
          key: bucket.x.getTime(),
          x: left,
          width,
          measured_y: split_y,
          measured_height: Math.max(0, baseline_y - split_y),
          projected_y: total_y,
          projected_height: Math.max(0, split_y - total_y),
          kind: bucket.kind,
          pending: ctx.isPending({ x: bucket.x, y: bucket.measured, row: bucket }),
          // Bucketed charts resolve `hoverTime` to the bucket's own start, so this compares like
          // for like. Without it the projected bars are the only ones on the chart that do not dim,
          // and the range drawn on top of them has nothing to stand out against.
          hovered: ctx.hoverTime?.getTime() === bucket.x.getTime()
        }
      ];
    })
  );

  let hatch_id = $derived(`projection-hatch-${id}`);
</script>

<defs>
  <SoFarPattern id="so-far-{id}" />
  <!--
    A diagonal hatch reads as "not measured" at any bar width, where a lighter fill alone just reads
    as a different series. The stripe carries an explicit stroke class: a pattern is resolved in its
    own context, so `currentColor` here is not the colour of the element referencing it.
  -->
  <pattern
    id={hatch_id}
    width="6"
    height="6"
    patternUnits="userSpaceOnUse"
    patternTransform="rotate(45)"
  >
    <line
      x1="0"
      y1="0"
      x2="0"
      y2="6"
      class={STROKE_COLORS[resolved_color]}
      stroke-width="3"
      opacity="0.75"
    />
  </pattern>
</defs>

<g clip-path="url(#{ctx.clipId})">
  {#each bars as bar (bar.key)}
    <g class="transition-opacity" opacity={ctx.hoverTime && !bar.hovered ? 0.55 : 1}>
      {#if bar.measured_height > 0}
        <rect
          class={FILL_COLORS[resolved_color]}
          opacity={bar.pending ? 0.38 : 1}
          x={bar.x}
          y={bar.measured_y}
          width={bar.width}
          height={bar.measured_height}
        />
        {#if bar.pending}
          <rect
            x={bar.x}
            y={bar.measured_y}
            width={bar.width}
            height={bar.measured_height}
            fill="url(#so-far-{id})"
            pointer-events="none"
            data-so-far="projection-measured"
          />
        {/if}
      {/if}

      {#if bar.projected_height > 0}
        {#if treatment === "dashed"}
          <rect
            fill="url(#{hatch_id})"
            x={bar.x}
            y={bar.projected_y}
            width={bar.width}
            height={bar.projected_height}
          />
          <rect
            class="fill-none {STROKE_COLORS[resolved_color]}"
            stroke-dasharray="4 3"
            stroke-width="1"
            x={bar.x}
            y={bar.projected_y}
            width={bar.width}
            height={bar.projected_height}
          />
        {:else}
          <rect
            class={FILL_COLORS[resolved_color]}
            opacity="0.28"
            x={bar.x}
            y={bar.projected_y}
            width={bar.width}
            height={bar.projected_height}
          />
        {/if}
      {/if}
    </g>
  {/each}
</g>
