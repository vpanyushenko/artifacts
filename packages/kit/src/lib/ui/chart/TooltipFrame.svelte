<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ChartMotion } from "./chart.d.ts";
  import { motionEnabled } from "./motion.svelte.js";

  let {
    children,
    motion,
    onresize
  }: {
    children: Snippet;
    motion: ChartMotion;
    onresize: (width: number) => void;
  } = $props();
  let width = $state(0);
  let height = $state(0);

  function measureWidth(value: number) {
    width = value;
    onresize(value);
  }
  let enabled = $derived(motionEnabled(() => motion));
</script>

<div
  data-chart-tooltip-frame
  class="overflow-hidden"
  style:width={width ? `${width}px` : undefined}
  style:height={height ? `${height}px` : undefined}
  style:transition={enabled ? "width 180ms ease-out, height 180ms ease-out" : "none"}
>
  <!-- Measure natural content independently of the animated frame, including padding. -->
  <div
    data-chart-tooltip-content
    class="w-max p-2"
    bind:offsetWidth={null, measureWidth}
    bind:offsetHeight={height}
  >
    {@render children()}
  </div>
</div>
