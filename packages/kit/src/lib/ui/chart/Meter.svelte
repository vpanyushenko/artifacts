<script lang="ts">
  import type { Color } from "#lib/utils/types.d.ts";
  import { METER_COLORS, METER_SEGMENT_COLORS } from "../../utils/colors.js";
  import { merge } from "../../utils/css.js";
  import { Tooltip } from "../tooltip/index.js";
  import type { ChartMotion } from "./chart.d.ts";
  import type { CssLengthPercentage, MeterSegment, MeterSize, MeterTone } from "./meter.d.ts";
  import { getContext } from "./meterContext.svelte.js";
  import { getStandaloneMeterLayout } from "./meterLayout.js";
  import { createChartSpring } from "./motion.svelte.js";

  type Props = {
    motion?: ChartMotion;
    value?: number;
    max: number;
    label?: string | number;
    valueLabel?: string | number;
    color?: Color;
    tone?: MeterTone;
    segments?: MeterSegment[];
    size?: MeterSize;
    labelWidth?: CssLengthPercentage;
    valueWidth?: CssLengthPercentage;
    class?: string;
  };

  let {
    motion = "smooth",
    value = 0,
    max,
    label = undefined,
    valueLabel = undefined,
    color = "gray",
    tone = "color",
    segments = undefined,
    size = "small",
    labelWidth = undefined,
    valueWidth = undefined,
    class: classes = ""
  }: Props = $props();

  const reading = createChartSpring(
    () => ({
      value,
      max,
      label: typeof valueLabel === "number" ? valueLabel : 0,
      segments: segments?.map((segment) => segment.value) ?? []
    }),
    () => motion,
    {
      reset: () =>
        segments?.map((segment) => `${segment.label}:${segment.tone ?? segment.color}`).join("|")
    }
  );
  const display_label = $derived.by(() => {
    if (typeof valueLabel !== "number") return valueLabel;

    return Number.isInteger(valueLabel) ? Math.round(reading.current.label) : reading.current.label;
  });
  const grouped = getContext();
  const percent = $derived(
    reading.current.max > 0
      ? Math.min(100, Math.max(0, (reading.current.value / reading.current.max) * 100))
      : 0
  );
  const standaloneLayout = $derived(
    getStandaloneMeterLayout({
      hasLabel: label !== undefined,
      hasValueLabel: valueLabel !== undefined,
      labelWidth,
      valueWidth
    })
  );

  // `small` is the original track and stays the default, so every existing caller renders
  // unchanged. The larger sizes are for a meter that IS the chart rather than a row indicator.
  const TRACK_HEIGHT = { small: "h-1.5", medium: "h-3", large: "h-5" };
  // A pill radius on a 20px track reads as a lozenge, so the large size squares off.
  const TRACK_RADIUS = { small: "rounded-full", medium: "rounded-full", large: "rounded-sm" };
  // gray-1000 is the text color, so a table column of those fills reads as a column of black bars.
  const NEUTRAL_TONE_FILLS = { neutral: "bg-gray-900", muted: "bg-gray-700" };
  const fill_color = $derived(tone === "color" ? METER_COLORS[color] : NEUTRAL_TONE_FILLS[tone]);

  // A segment with a tone takes the single meter's gray for it: the gray segment color is nearly
  // the track's own in dark.
  function readSegmentFill(segment: MeterSegment) {
    return segment.tone ? NEUTRAL_TONE_FILLS[segment.tone] : METER_SEGMENT_COLORS[segment.color];
  }

  function segmentWidth(segment_value: number) {
    return reading.current.max > 0
      ? Math.max(0, Math.min(100, (segment_value / reading.current.max) * 100))
      : 0;
  }
</script>

<div
  class={merge("grid items-center text-xs", classes)}
  style:grid-column={grouped ? "1 / -1" : undefined}
  style:grid-template-columns={grouped ? "subgrid" : standaloneLayout.columns}
  style:column-gap={grouped ? undefined : "0.75rem"}
>
  {#if label !== undefined}
    <div class="meter-label whitespace-nowrap text-gray-900" style:width={labelWidth}>
      {label}
    </div>
  {/if}
  <div
    class={merge(
      "relative overflow-hidden bg-gray-alpha-200",
      TRACK_HEIGHT[size],
      TRACK_RADIUS[size]
    )}
    style:grid-column={grouped ? 2 : standaloneLayout.trackColumn}
  >
    {#if segments}
      <!--
        Stacked: the track is the whole of `max` and each segment is a claim on it. Segments are
        drawn in order and are NOT sorted, because their order is the caller's statement about
        sequence — what is spent before what is merely reserved.
      -->
      <div class="flex h-full">
        {#each segments as segment, index (index)}
          <div
            class="h-full"
            style:width="{segmentWidth(reading.current.segments[index] ?? segment.value)}%"
          >
            {#if segment.label}
              <Tooltip label={segment.label} fill class="h-full">
                <div class="h-full w-full {readSegmentFill(segment)}"></div>
              </Tooltip>
            {:else}
              <div class="h-full w-full {readSegmentFill(segment)}"></div>
            {/if}
          </div>
        {/each}
      </div>
    {:else}
      <div class={merge("h-full", TRACK_RADIUS[size], fill_color)} style="width: {percent}%"></div>
    {/if}
  </div>
  {#if valueLabel !== undefined}
    <div
      class="text-right whitespace-nowrap text-gray-700 tabular-nums"
      style:width={valueWidth}
      style:grid-column={grouped ? 3 : standaloneLayout.valueColumn}
    >
      {display_label}
    </div>
  {/if}
</div>

<style>
  .meter-label {
    grid-column: 1;
  }
</style>
