<script lang="ts">
  import type { Color } from "#lib/utils/types.d.ts";
  import { area, curveLinear, curveMonotoneX, curveStep, line } from "d3-shape";
  import type { CurveFactory } from "d3-shape";
  import { merge } from "../../utils/css.js";
  import type { ChartCurve } from "./chart.d.ts";

  /**
   * A trend with no axes, sized to sit in a table cell or beside a stat. It fills its container's
   * width (set one with `class`, such as `w-24`) and draws at a fixed `height`. Each line scales to
   * its own extent unless `min`/`max` give rows a shared scale, so by default it answers "what shape
   * did this series have" and leaves "how big" to the number beside it.
   */
  type Props = {
    data: number[];
    type?: "line" | "area" | "bar";
    color?: Color;
    height?: number;
    curve?: ChartCurve;
    strokeWidth?: number;
    showLastDot?: boolean;
    min?: number;
    max?: number;
    class?: string;
  };

  let {
    data,
    type = "line",
    color = "gray",
    height = 24,
    curve = "smooth",
    strokeWidth = 1.5,
    showLastDot = false,
    min = undefined,
    max = undefined,
    class: classes = ""
  }: Props = $props();

  // -700, the legend-swatch shade: chart lines use -500, which is pale in light themes and navy in
  // dark ones, and a 1.5px line in a table row cannot afford either. -700 holds in every theme.
  const STROKES: Record<Color, string> = {
    blue: "stroke-blue-700",
    red: "stroke-red-700",
    amber: "stroke-amber-700",
    green: "stroke-green-700",
    teal: "stroke-teal-700",
    purple: "stroke-purple-700",
    pink: "stroke-pink-700",
    lime: "stroke-lime-700",
    indigo: "stroke-indigo-700",
    fuchsia: "stroke-fuchsia-700",
    orange: "stroke-orange-700",
    gray: "stroke-gray-700"
  };
  const FILLS: Record<Color, string> = {
    blue: "fill-blue-700",
    red: "fill-red-700",
    amber: "fill-amber-700",
    green: "fill-green-700",
    teal: "fill-teal-700",
    purple: "fill-purple-700",
    pink: "fill-pink-700",
    lime: "fill-lime-700",
    indigo: "fill-indigo-700",
    fuchsia: "fill-fuchsia-700",
    orange: "fill-orange-700",
    gray: "fill-gray-700"
  };
  const CURVES: Record<ChartCurve, CurveFactory> = {
    linear: curveLinear,
    smooth: curveMonotoneX,
    step: curveStep
  };
  // Area under the line, at the opacity ChartArea uses.
  const AREA_OPACITY = 0.18;
  const BAR_GAP_RATIO = 0.2;

  let width = $state(0);

  // Keeps the stroke and the last dot inside the box at the extremes.
  let inset = $derived(Math.max(strokeWidth, 2) + 1);
  // A line shows the raw trend, so it takes the tight extent; area and bar read as magnitude and
  // keep zero in the scale.
  let is_anchored = $derived(type === "area" || type === "bar");
  let low = $derived(min ?? (is_anchored ? Math.min(0, ...data) : Math.min(...data)));
  let high = $derived(max ?? Math.max(...data));

  function scaleY(value: number) {
    if (high === low) return height / 2;

    return inset + (1 - (value - low) / (high - low)) * (height - 2 * inset);
  }

  function scaleX(index: number) {
    if (data.length <= 1) return width / 2;

    return (index / (data.length - 1)) * width;
  }

  let line_path = $derived.by(() => {
    if (data.length === 0 || width === 0) return "";

    const generate = line<number>()
      .x((_, index) => scaleX(index))
      .y((value) => scaleY(value))
      .curve(CURVES[curve]);

    return generate(data) ?? "";
  });

  let area_path = $derived.by(() => {
    if (type !== "area" || data.length === 0 || width === 0) return "";

    const generate = area<number>()
      .x((_, index) => scaleX(index))
      .y0(scaleY(Math.max(low, 0)))
      .y1((value) => scaleY(value))
      .curve(CURVES[curve]);

    return generate(data) ?? "";
  });

  let bars = $derived.by(() => {
    if (type !== "bar" || data.length === 0 || width === 0) return [];

    const band = width / data.length;
    const bar_width = Math.max(1, band * (1 - BAR_GAP_RATIO));
    const base = scaleY(Math.max(low, 0));

    return data.map((value, index) => {
      const top = scaleY(value);

      return {
        x: index * band + (band - bar_width) / 2,
        y: Math.min(top, base),
        width: bar_width,
        height: Math.max(0, Math.abs(top - base))
      };
    });
  });

  let last_point = $derived(
    data.length > 0 && width > 0
      ? { x: scaleX(data.length - 1), y: scaleY(data[data.length - 1]) }
      : null
  );
</script>

<div
  bind:clientWidth={width}
  class={merge("w-full shrink-0", classes)}
  style:height="{height}px"
  aria-hidden="true"
>
  {#if width > 0 && data.length > 0}
    <svg class="block overflow-visible" {width} {height} viewBox="0 0 {width} {height}">
      {#if type === "bar"}
        {#each bars as bar, index (index)}
          <rect
            class={FILLS[color]}
            x={bar.x}
            y={bar.y}
            width={bar.width}
            height={bar.height}
            rx="1"
          ></rect>
        {/each}
      {:else}
        {#if type === "area"}
          <path class={FILLS[color]} d={area_path} opacity={AREA_OPACITY}></path>
        {/if}
        <path
          class="fill-none {STROKES[color]}"
          d={line_path}
          stroke-width={strokeWidth}
          stroke-linejoin="round"
          stroke-linecap="round"
        ></path>
        {#if last_point && (showLastDot || data.length === 1)}
          <circle class={FILLS[color]} cx={last_point.x} cy={last_point.y} r="2"></circle>
        {/if}
      {/if}
    </svg>
  {/if}
</div>
