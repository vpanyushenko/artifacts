<script lang="ts">
  import { BG_COLORS } from "../../utils/colors.js";
  import { merge } from "../../utils/css.js";
  import type { Color } from "../../utils/types.d.ts";

  type Props = {
    value: number;
    max?: number;
    color?: Color;
    size?: "small" | "medium";
    isStarted?: boolean;
    glideMs?: number;
    label?: string;
    class?: string;
  };

  let {
    value,
    max = 100,
    color = "purple",
    size = "small",
    isStarted = true,
    glideMs = 1000,
    label = undefined,
    class: classes = ""
  }: Props = $props();

  const TRACK_HEIGHTS = { small: "h-1.5", medium: "h-2.5" };
  // The dot a started bar shows at 0% is as wide as the track is tall, so it reads as a round end.
  const MIN_FILL_WIDTHS = { small: "min-w-1.5", medium: "min-w-2.5" };

  let percent = $derived(max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0);
</script>

<div
  class={merge("w-full overflow-hidden rounded-full bg-gray-300", TRACK_HEIGHTS[size], classes)}
  role="progressbar"
  aria-label={label}
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={isStarted ? Math.round(percent) : undefined}
>
  {#if isStarted}
    <!-- A linear transition as long as the caller's update interval turns a value set every second
         into a steady glide. -->
    <div
      class={merge("h-full rounded-full", MIN_FILL_WIDTHS[size], BG_COLORS[color])}
      style:width="{percent}%"
      style:transition="width {glideMs}ms linear, background-color 300ms ease-out"
    ></div>
  {/if}
</div>
