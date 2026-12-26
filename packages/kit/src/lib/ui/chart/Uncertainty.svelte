<script lang="ts">
  import { FILL_COLORS } from "#lib/utils/colors.js";
  import type { SeriesColor } from "#lib/utils/types.d.ts";
  import { area, curveMonotoneX } from "d3-shape";
  import type { Area } from "d3-shape";
  import { getChartContext } from "./context.svelte.js";

  /**
   * The range a projected reading could fall in.
   *
   * `shape` picks how the range is drawn, not what it means. A continuous family reads it as a band
   * following the line; a bucketed family reads it as a region across the bar's own width, because a
   * hairline sized by a tight interval is a few pixels tall and looks like a rendering artefact. The
   * region assumes a SINGLE column lane: it registers its extent but no series, so it cannot ask the
   * container for a lane split, and over grouped multi-series bars it would span the whole bucket.
   */
  type Props = {
    rows: {
      x: Date;
      expected: number | null;
      lo: number | null;
      hi: number | null;
      projected: boolean;
    }[];
    shape?: "band" | "region";
    color?: SeriesColor;
    label?: string;
    padding?: number;
    solid?: boolean;
    /** Plots against the right-hand y axis, which the chart adds for a second unit. */
    axis?: "left" | "right";
  };

  let {
    rows,
    shape = "band",
    color,
    label,
    padding = 0.2,
    solid = false,
    axis = "left"
  }: Props = $props();

  const ctx = getChartContext();
  let y_scale = $derived(axis === "right" ? ctx.yRightScale : ctx.yScale);

  let resolved_color = $derived(color ?? (label !== undefined ? ctx.colorFor(label) : "blue"));
  const id = $props.id();

  // The tooltip reads the range from here when the projection's rows carry none of their own.
  const band = {
    id,
    get label() {
      return label;
    },
    get rows() {
      return rows;
    }
  };

  $effect(() => ctx.registerBand(band));

  // The y axis covers the whole range, so the chart never cuts off a bound the tooltip reports.
  const entry = {
    get axis() {
      return axis;
    },
    id,
    type: "uncertainty",
    get series() {
      return [];
    },
    get extent(): [number, number] | null {
      let lo = Infinity;
      let hi = -Infinity;

      for (const row of rows) {
        if (!row.projected || typeof row.lo !== "number" || typeof row.hi !== "number") continue;
        if (row.lo < lo) lo = row.lo;
        if (row.hi > hi) hi = row.hi;
      }

      return Number.isFinite(lo) ? [lo, hi] : null;
    },
    get downsampled() {
      return false;
    }
  };

  $effect(() => ctx.registerMark(entry));

  // Includes the last measured row so a band starts flush against the solid line rather than
  // opening a gap at the boundary.
  let band_rows = $derived.by(() => {
    const first = rows.findIndex((one) => one.projected);

    if (first < 0) return [];

    return rows.slice(Math.max(0, first - 1));
  });

  let generator = $derived.by(() => {
    const generate: Area<{ x: Date; lo: number | null; hi: number | null }> = area();

    return generate
      .defined((one) => typeof one.lo === "number" && typeof one.hi === "number")
      .x((one) => ctx.xAt(one.x))
      .y0((one) => y_scale(one.lo ?? 0))
      .y1((one) => y_scale(one.hi ?? 0))
      .curve(curveMonotoneX);
  });

  let regions = $derived(
    rows.flatMap((row) => {
      if (!row.projected) return [];
      if (typeof row.lo !== "number" || typeof row.hi !== "number") return [];
      if (typeof row.expected !== "number") return [];

      const [edge_start, edge_end] = ctx.xEdges(row.x);
      // Matches the column's own padding, or the region overhangs the bar it belongs to and reads
      // as a separate element floating behind the chart.
      const width = Math.max(2, (edge_end - edge_start) * (1 - padding));
      const y_hi = y_scale(row.hi);

      return [
        {
          key: row.x.getTime(),
          x: ctx.xAt(row.x) - width / 2,
          width,
          y: y_hi,
          height: Math.max(1, y_scale(row.lo) - y_hi),
          hovered: ctx.hoverTime?.getTime() === row.x.getTime()
        }
      ];
    })
  );
</script>

<g clip-path="url(#{ctx.clipId})">
  {#if shape === "band"}
    {#if band_rows.length > 1}
      <!--
        `solid` belongs with a striped projected fill. Two translucent washes over each other read as
        neither one's boundary, which is what striping the fill was for; once the texture separates
        them the band can carry weight and finally reads as a region with edges.
      -->
      <path
        class={FILL_COLORS[resolved_color]}
        opacity={solid ? 0.55 : 0.16}
        d={generator(band_rows)}
      ></path>
    {/if}
  {:else}
    {#each regions as one (one.key)}
      <rect
        class="{FILL_COLORS[resolved_color]} transition-opacity"
        opacity={ctx.hoverTime && !one.hovered ? 0.3 : 0.55}
        x={one.x}
        y={one.y}
        width={one.width}
        height={one.height}
      />
    {/each}
  {/if}
</g>
