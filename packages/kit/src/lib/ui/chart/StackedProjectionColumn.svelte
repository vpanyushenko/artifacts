<script lang="ts">
  import { STROKE_COLORS } from "#lib/utils/colors.js";
  import { getColor } from "./colors.js";
  import { getChartContext } from "./context.svelte.js";

  /**
   * Projected months of a stacked column chart, drawn as one ghost bar per bucket: hatched segments
   * per series in stack order, dash-outlined as a whole. A month carrying `measured_segments` is the
   * in-progress straddler: the measured stack stays solid (drawn by the column mark) and only each
   * series' remainder above its measured pace is hatched on top.
   */
  type Props = {
    months: {
      x: Date;
      segments: { label: string; value: number; lo?: number | null; hi?: number | null }[];
      total: number;
      measured_segments?: { label: string; value: number }[];
      interval?: { lo: number; hi: number };
    }[];
    totals: { x: Date; y: number | null }[];
    colors: Record<string, string>;
    warnings?: Record<string, boolean>;
    /** Names the total in the readout and in `warnings`, where several stacks share one readout. */
    totalLabel?: string;
    padding?: number;
    /** Plots against the right-hand y axis, which the chart adds for a second unit. */
    axis?: "left" | "right";
  };

  let {
    months,
    totals,
    colors,
    warnings = {},
    totalLabel = "Total",
    padding = 0.2,
    axis = "left"
  }: Props = $props();

  function colorFor(label: string) {
    return getColor(colors[label]);
  }

  const ctx = getChartContext();
  let y_scale = $derived(axis === "right" ? ctx.yRightScale : ctx.yScale);
  let y_domain = $derived(axis === "right" ? ctx.yRightDomain : ctx.yDomain);
  const id = $props.id();

  // Tooltip readings: every series' projection on projected months, plus a Total series that reads
  // on every month, measured sum before the boundary and projected sum after. A stack of one series
  // has no total apart from that series, so it reads alone.
  let series = $derived.by(() => {
    const labels = [...new Set(months.flatMap((one) => one.segments.map((s) => s.label)))];
    const topic_series = labels.map((label) => ({
      key: label,
      warn: Boolean(warnings[label]),
      color: colorFor(label),
      points: months.map((one) => {
        const segment = one.segments.find((s) => s.label === label);

        return {
          x: one.x,
          y: segment?.value ?? null,
          projected: true,
          lo: segment?.lo ?? undefined,
          hi: segment?.hi ?? undefined,
          row: one
        };
      })
    }));

    if (labels.length === 1) return topic_series;

    // Measured and projected Total readings register as SEPARATE entries under one key: the hover
    // resolves one point per entry, so a single mixed array would hide the projected sibling and
    // the in-progress bucket's Total would never state its landing.
    const measured_totals = totals.map((one) => ({
      x: one.x,
      y: one.y,
      projected: false,
      row: one
    }));

    const projected_totals = months.map((one) => ({
      x: one.x,
      y: one.total,
      projected: true,
      lo: one.interval?.lo,
      hi: one.interval?.hi,
      row: one
    }));

    return [
      ...topic_series,
      { key: totalLabel, color: "gray" as const, points: measured_totals },
      {
        key: totalLabel,
        color: "gray" as const,
        warn: Boolean(warnings[totalLabel]),
        points: projected_totals
      }
    ];
  });

  const entry = {
    get axis() {
      return axis;
    },
    id,
    type: "projection-column",
    get series() {
      return series;
    },
    get extent() {
      let hi = -Infinity;

      for (const one of months) if (one.total > hi) hi = one.total;
      for (const one of totals) if (typeof one.y === "number" && one.y > hi) hi = one.y;
      return Number.isFinite(hi) ? ([0, hi] as [number, number]) : null;
    },
    get downsampled() {
      return false;
    },
    // Zero lanes: the measured stack already owns the column band, and claiming one here would
    // split every bar's width in half the way ProjectionColumn does beside a ChartColumn.
    get lanes() {
      return 0;
    }
  };

  $effect(() => ctx.registerMark(entry));

  let baseline_y = $derived(y_scale(Math.max(0, y_domain[0])));

  let bars = $derived(
    months.map((one) => {
      const [edge_start, edge_end] = ctx.xEdges(one.x);
      const width = Math.max(1, (edge_end - edge_start) * (1 - padding));
      const left = ctx.xAt(one.x) - width / 2;

      // The straddling month builds on top of its solid measured stack; a pure-future month
      // builds from the baseline. Each series contributes only its remainder above measured pace.
      const measured_at = new Map(
        (one.measured_segments ?? []).map((segment) => [segment.label, segment.value])
      );

      let cumulative = (one.measured_segments ?? []).reduce((sum, s) => sum + s.value, 0);
      const base_y = y_scale(cumulative);

      const segments = one.segments
        .map((segment) => ({
          label: segment.label,
          value: Math.max(0, segment.value - (measured_at.get(segment.label) ?? 0))
        }))
        .filter((segment) => segment.value > 0)
        .map((segment) => {
          const from = cumulative;

          cumulative += segment.value;

          const top = y_scale(cumulative);

          return {
            label: segment.label,
            color: colorFor(segment.label),
            y: top,
            height: Math.max(0, y_scale(from) - top)
          };
        });

      const top_y = y_scale(cumulative);

      return {
        key: one.x.getTime(),
        left,
        width,
        segments,
        top_y,
        outline_height: Math.max(0, base_y - top_y),
        hovered: ctx.hoverTime?.getTime() === one.x.getTime()
      };
    })
  );

  let hatch_colors = $derived([
    ...new Set(months.flatMap((one) => one.segments.map((s) => colorFor(s.label))))
  ]);
</script>

<defs>
  {#each hatch_colors as hatch_color (hatch_color)}
    <pattern
      id="stacked-ghost-{id}-{hatch_color}"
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
        class={STROKE_COLORS[hatch_color]}
        stroke-width="3"
        opacity="0.75"
      />
    </pattern>
  {/each}
</defs>

<g clip-path="url(#{ctx.clipId})">
  {#each bars as bar (bar.key)}
    <g class="transition-opacity" opacity={ctx.hoverTime && !bar.hovered ? 0.55 : 1}>
      {#each bar.segments as segment (segment.label)}
        <rect
          fill="url(#stacked-ghost-{id}-{segment.color})"
          x={bar.left}
          y={segment.y}
          width={bar.width}
          height={segment.height}
        />
      {/each}

      {#if bar.outline_height > 0}
        <rect
          class="fill-none {STROKE_COLORS.gray}"
          stroke-dasharray="4 3"
          stroke-width="1"
          x={bar.left}
          y={bar.top_y}
          width={bar.width}
          height={bar.outline_height}
        />
      {/if}
    </g>
  {/each}
</g>
