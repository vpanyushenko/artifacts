<script lang="ts">
  import { FILL_COLORS } from "#lib/utils/colors.js";
  import type { Color } from "#lib/utils/types.d.ts";
  import { defaultSeriesLabel, resolveChannels, resolveMark } from "./channels.js";
  import type { Channel } from "./channels.js";
  import { getChartContext } from "./context.svelte.js";

  /** Points, undrawn between. */
  type Props = {
    data?: any[];
    x?: Channel;
    y: Channel;
    z?: Channel;
    label?: string;
    color?: Color | string | Record<string, string>;
    radius?: number;
    opacity?: number;
    /** Plots against the right-hand y axis, which the chart adds for a second unit. */
    axis?: "left" | "right";
  };

  let { data, x, y, z, label, color, radius = 3, opacity = 0.75, axis = "left" }: Props = $props();

  const ctx = getChartContext();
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
      seriesOrder: ctx.seriesOrder,
      downsample: channels.downsample
    })
  );

  const entry = {
    get axis() {
      return axis;
    },
    id,
    type: "scatter",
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
</script>

<g clip-path="url(#{ctx.clipId})">
  {#each resolved.series as one (one.key)}
    {#each one.points as point, index (`${point.x.getTime()}-${index}`)}
      {#if point.y !== null}
        <circle
          class={FILL_COLORS[ctx.colorFor(one.key)]}
          cx={ctx.xAt(point.x)}
          cy={y_scale(point.y)}
          r={radius}
          {opacity}
        />
      {/if}
    {/each}
  {/each}
</g>
