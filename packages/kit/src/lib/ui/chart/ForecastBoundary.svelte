<script lang="ts">
  import { getChartContext } from "./context.svelte.js";

  /** The divider between measured and projected, plus the optional tint behind the projected side. */
  type Props = { at: Date; tint?: boolean; label?: string };

  let { at, tint = false, label = "now" }: Props = $props();

  const ctx = getChartContext();

  // Placed on the raw scale, not through `xAt`: the boundary is the INSTANT the data ran out, and
  // anchoring it to a bucket centre would put the divider at the middle of March when the data
  // actually stops on the 8th — which is the very thing the split bar is explaining.
  let boundary_x = $derived(ctx.xScale(at));
  let tint_width = $derived(Math.max(0, ctx.width - boundary_x));

  const LABEL_GAP = 4;

  let label_element: SVGTextElement | undefined = $state();
  let label_width = $state(0);

  // Measured after it renders: its width decides whether it fits to the right of the line.
  $effect(() => {
    if (!label_element || !label) return;

    label_width = label_element.getComputedTextLength();
  });

  // To the right of the line, or to its left where the right runs out of plot.
  let is_label_left = $derived(boundary_x + LABEL_GAP + label_width > ctx.width);
</script>

<g clip-path="url(#{ctx.clipId})">
  {#if tint}
    <!-- The alpha scale rather than a gray shade with an opacity: a flat gray tint that reads on
         light backgrounds disappears entirely on dark ones. -->
    <rect
      class="fill-gray-alpha-100"
      opacity="0.6"
      x={boundary_x}
      y="0"
      width={tint_width}
      height={ctx.height}
    />
  {/if}
  <line
    class="stroke-gray-600"
    x1={boundary_x}
    x2={boundary_x}
    y1="0"
    y2={ctx.height}
    stroke-width="1"
    stroke-dasharray="3 3"
  />
  <text
    bind:this={label_element}
    class="fill-gray-700 text-xs"
    x={is_label_left ? boundary_x - LABEL_GAP : boundary_x + LABEL_GAP}
    y="12"
    text-anchor={is_label_left ? "end" : "start"}
  >
    {label}
  </text>
</g>
