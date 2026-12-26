<script lang="ts">
  import Marker from "../marker/Marker.svelte";
  import type { ChartMarkerEntry } from "./context.svelte.js";

  /** Where a `<ChartMarker>` lands: `x` and `y` inside the plot, `left` and `top` its offset. */
  type Props = {
    marker: ChartMarkerEntry;
    x: number;
    y: number;
    left: number;
    top: number;
    width: number;
  };

  let { marker, x, y, left, top, width }: Props = $props();

  const LABEL_GAP_PX = 4;
  const RADII = { circle: "rounded-full", square: "rounded-xs", pill: "rounded-full" };

  let marker_width = $state(0);
  let marker_height = $state(0);
  let label_width = $state(0);
  let label_height = $state(0);

  let is_inside = $derived(x >= 0 && x <= width);
  let is_ring = $derived(marker.variant.startsWith("ring"));

  // Above the marker unless that runs past the top, then below it. Centred unless that runs past a
  // side, then aligned to the marker's edge on that side.
  let label_position = $derived.by(() => {
    let label_left = x - label_width / 2;

    if (label_left < 0) label_left = Math.max(0, x - marker_width / 2);
    else if (label_left + label_width > width) {
      label_left = Math.min(width, x + marker_width / 2) - label_width;
    }

    let label_top = y - marker_height / 2 - LABEL_GAP_PX - label_height;

    if (label_top < 0) label_top = y + marker_height / 2 + LABEL_GAP_PX;

    return { left: left + label_left, top: top + label_top };
  });
</script>

{#if is_inside}
  <div
    class="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
    style:left="{left + x}px"
    style:top="{top + y}px"
    bind:offsetWidth={marker_width}
    bind:offsetHeight={marker_height}
    data-chart-marker={marker.variant}
  >
    <Marker
      shape={marker.shape}
      variant={marker.variant}
      size={marker.size}
      color={marker.color}
      animation={marker.animation}
      class={is_ring ? `bg-background-100 ${RADII[marker.shape]}` : ""}
    />
  </div>

  {#if marker.label}
    <div
      class="pointer-events-none absolute z-20 text-xs font-medium whitespace-nowrap text-gray-1000"
      style:left="{label_position.left}px"
      style:top="{label_position.top}px"
      bind:offsetWidth={label_width}
      bind:offsetHeight={label_height}
      data-chart-marker-label
    >
      {marker.label}
    </div>
  {/if}
{/if}
