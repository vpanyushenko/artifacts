<script lang="ts">
  import { FILL_COLORS, STROKE_COLORS } from "../../utils/colors.js";
  import type { Color } from "../../utils/types.d.ts";

  type Props = {
    percent: number;
    color: Color | "dark" | "light";
  };

  let { percent = $bindable(0), color = "dark" }: Props = $props();

  function describeArc(x: number, y: number, radius: number, startAngle: number, endAngle: number) {
    if (endAngle - startAngle >= 360) {
      // If the arc is a full circle, use a different SVG command
      return [
        "M",
        x,
        y,
        "m",
        -radius,
        0,
        "a",
        radius,
        radius,
        0,
        1,
        1,
        radius * 2,
        0,
        "a",
        radius,
        radius,
        0,
        1,
        1,
        -radius * 2,
        0
      ].join(" ");
    }

    const start = polarToCartesian(x, y, radius, endAngle);
    const end = polarToCartesian(x, y, radius, startAngle);

    const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";

    const d = [
      "M",
      start.x,
      start.y,
      "A",
      radius,
      radius,
      0,
      largeArcFlag,
      0,
      end.x,
      end.y,
      "L",
      x,
      y,
      "L",
      start.x,
      start.y
    ].join(" ");

    return d;
  }

  function polarToCartesian(
    centerX: number,
    centerY: number,
    radius: number,
    angleInDegrees: number
  ) {
    const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;

    return {
      x: centerX + radius * Math.cos(angleInRadians),
      y: centerY + radius * Math.sin(angleInRadians)
    };
  }

  function calcPercent(percent: number) {
    const progress = percent / 100;

    if (progress <= 0) return 0;
    if (progress >= 1) return 1;

    return progress;
  }
</script>

{#if color === "light"}
  <svg class="h-full w-full" viewBox="0 0 100 100">
    <circle class="fill-none stroke-background-100 stroke-1" cx="50" cy="50" r="45" />
    <path class="fill-background-100" d={describeArc(50, 50, 45, 0, calcPercent(percent) * 360)} />
  </svg>
{:else if color === "dark"}
  <svg class="h-full w-full" viewBox="0 0 100 100">
    <circle class="fill-none stroke-gray-1000 stroke-1" cx="50" cy="50" r="45" />
    <path class="fill-gray-1000" d={describeArc(50, 50, 45, 0, calcPercent(percent) * 360)} />
  </svg>
{:else}
  <svg class="h-full w-full" viewBox="0 0 100 100">
    <circle
      class="fill-none {color ? STROKE_COLORS[color] : 'stroke-primary'} stroke-1"
      cx="50"
      cy="50"
      r="45"
    />
    <path
      class={color ? FILL_COLORS[color] : "fill-primary"}
      d={describeArc(50, 50, 45, 0, calcPercent(percent) * 360)}
    />
  </svg>
{/if}
