<script lang="ts">
  import { merge } from "../../utils/css.js";

  /**
   * A signed percent change, colored by whether the move is good. The sign carries the direction and
   * the color carries the judgement, so an error metric passes `goodDirection="down"` and a drop
   * reads green. `null` means there was nothing to compare against, such as a series new in this
   * range, and renders `newLabel`. Inherits its font size, so it sits in a table cell or a caption.
   */
  type Props = {
    /** Percent change against the previous period: 12.5 is +12.5%. */
    value: number | null;
    goodDirection?: "up" | "down";
    newLabel?: string;
    class?: string;
  };

  let { value, goodDirection = "up", newLabel = "New", class: classes = "" }: Props = $props();

  // Same precision as ChartStat's change badge.
  function formatMagnitude(magnitude: number) {
    return magnitude >= 100 ? Math.round(magnitude).toLocaleString("en-US") : magnitude.toFixed(1);
  }

  let magnitude = $derived(value === null ? null : formatMagnitude(Math.abs(value)));
  // A change that rounds to zero at the shown precision is no change, whatever its sign.
  let is_flat = $derived(magnitude === "0.0");
  let text = $derived.by(() => {
    if (value === null || magnitude === null) return newLabel;
    if (is_flat) return "0%";

    return `${value > 0 ? "+" : "-"}${magnitude}%`;
  });
  let tone_class = $derived.by(() => {
    if (value === null || is_flat) return "text-gray-800";

    const is_good = goodDirection === "up" ? value > 0 : value < 0;

    return is_good ? "text-green-800" : "text-red-800";
  });
</script>

<span class={merge("whitespace-nowrap tabular-nums", tone_class, classes)}>{text}</span>
