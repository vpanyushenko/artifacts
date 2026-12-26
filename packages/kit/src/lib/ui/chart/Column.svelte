<script lang="ts">
  import { FILL_COLORS } from "#lib/utils/colors.js";
  import type { Color } from "#lib/utils/types.d.ts";
  import { defaultSeriesLabel, resolveChannels, resolveMark } from "./channels.js";
  import type { Channel, ChartSeries, ChartStackedSeries } from "./channels.js";
  import { getChartContext } from "./context.svelte.js";
  import SoFarPattern from "./SoFarPattern.svelte";

  type Props = {
    data?: any[];
    x?: Channel;
    y: Channel;
    z?: Channel;
    label?: string;
    color?: Color | string | Record<string, string>;
    padding?: number;
    stack?: boolean;
    maxSeries?: number;
    otherLabel?: string;
    /** Plots against the right-hand y axis, which the chart adds for a second unit. */
    axis?: "left" | "right";
  };

  let { data, x, y, z, label, color, padding = 0.2, stack = false, maxSeries, otherLabel, axis = "left" }: Props = $props(); // prettier-ignore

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

  let drawn = $derived(resolved.stacked ?? resolved.series);

  const entry = {
    get axis() {
      return axis;
    },
    id,
    type: "column",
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
    },
    // A stacked mark occupies ONE lane however many series it holds, because they share a bar.
    get lanes() {
      return stack ? 1 : Math.max(1, resolved.series.length);
    }
  };

  $effect(() => ctx.registerMark(entry));

  // The pixel row a column grows FROM. Negative values grow downward from it, which is what makes a
  // signed series readable at all; the shipped chart already draws this correctly and only fails to
  // put the negative half inside the domain.
  let baseline_y = $derived.by(() => {
    const [lo, hi] = y_domain;

    return y_scale(Math.min(Math.max(0, lo), hi));
  });

  /**
   * Grouped columns divide the bucket span between them; stacked ones each take the WHOLE span and
   * are separated vertically instead. That is the only geometric difference between the two modes.
   */
  function barsFor(one: ChartSeries | ChartStackedSeries, series_index: number) {
    return one.points.flatMap((point, point_index) => {
      if (point.y === null) return [];

      // Bucketed rows own their whole calendar bucket, so widths vary with the calendar rather than
      // sharing one fixed step.
      const [edge_start, edge_end] = ctx.xEdges(point.x);
      const span = Math.max(1, edge_end - edge_start);
      const group_width = span * (1 - padding);

      // Width and offset come from the CHART-WIDE lane allocation, so two separate column marks
      // divide the bucket between them instead of both claiming all of it.
      const lane = ctx.laneFor(id);
      const width = stack ? group_width / lane.total : group_width / lane.total;
      const left =
        ctx.xAt(point.x) - group_width / 2 + (lane.offset + (stack ? 0 : series_index)) * width;

      // A stacked bar spans its band; a grouped one spans from the zero line to its value. Keyed on
      // the POINT carrying a band rather than on the `stack` prop, because only the point proves
      // which shape it is — a boolean cannot narrow the union it produced.
      const has_band = "y0" in point && "y1" in point;
      const top = has_band ? y_scale(point.y1) : y_scale(point.y);
      const bottom = has_band ? y_scale(point.y0) : baseline_y;

      return [
        {
          // Index-qualified, because a timestamp is NOT unique within a series: raw rows can carry
          // two readings for the same instant, and keying on the timestamp alone aborts the whole
          // render with a duplicate-key error rather than drawing them.
          key: `${point.x.getTime()}-${point_index}`,
          x: left,
          y: Math.min(top, bottom),
          width,
          height: Math.abs(top - bottom),
          pending: ctx.isPending(point),
          emphasis:
            ctx.hoverX === null
              ? 1
              : 0.55 +
                0.45 * Math.max(0, 1 - Math.abs(ctx.xAt(point.x) - ctx.hoverX) / Math.max(1, span))
        }
      ];
    });
  }
</script>

<!-- Hover DIMS the other bars rather than brightening the hovered one, which would compete with
     the height for the reader's attention. -->
<defs><SoFarPattern id="so-far-{id}" /></defs>
<g clip-path="url(#{ctx.clipId})">
  {#each drawn as one, series_index (one.key)}
    {#each barsFor(one, series_index) as bar (bar.key)}
      <rect
        class={FILL_COLORS[ctx.colorFor(one.key)]}
        opacity={bar.emphasis * (bar.pending ? 0.38 : 1)}
        x={bar.x}
        y={bar.y}
        width={bar.width}
        height={bar.height}
      />
      {#if bar.pending}
        <rect
          x={bar.x}
          y={bar.y}
          width={bar.width}
          height={bar.height}
          fill="url(#so-far-{id})"
          opacity={bar.emphasis}
          pointer-events="none"
          data-so-far="column"
        />
      {/if}
    {/each}
  {/each}
</g>
