<script lang="ts">
  import { format as d3Format } from "d3-format";
  import { formatNumberShort } from "../../utils/formatters.js";
  import { getChartContext } from "./context.svelte.js";

  /** Presentation only. The domain lives on `<Chart y={{ ... }}>` (and `yRight` for the right). */
  type Props = {
    ticks?: number;
    grid?: boolean;
    format?: (value: number) => string;
    label?: string;
    /**
     * `right` labels the scale of the marks given `axis="right"`. Its ticks sit on the left axis'
     * gridlines, so it draws labels only.
     */
    side?: "left" | "right";
  };

  let { ticks, grid = true, format, label, side = "left" }: Props = $props();

  const ctx = getChartContext();
  let is_right = $derived(side === "right");
  let scale = $derived(is_right ? ctx.yRightScale : ctx.yScale);
  let config = $derived(is_right ? ctx.yRightConfig : ctx.yConfig);

  // Defaults to the tick count the domain was rounded against (fitted to the plot's height), so
  // labels land on the values the rounding actually chose rather than on a second, unrelated set.
  let tick_count = $derived(ticks ?? ctx.yTicks);

  function defaultFormat(value: number) {
    if (value === 0) return "0";

    // Abbreviated as the tooltip abbreviates: 6K, 1.2M, 2B (d3's SI prefixes read 6k and 2G).
    return Math.abs(value) >= 1000 ? formatNumberShort(value) : d3Format("~g")(value);
  }

  // Falls back to the container's formatter, which is also what the tooltip uses, so the axis and
  // the tooltip cannot disagree about the same number unless a caller deliberately overrides here.
  let render_value = $derived(format ?? config.format ?? defaultFormat);

  // Only an EXPLICIT formatter is published upward, so `format` here and `y.format` on the
  // container still produce one tooltip. The compact default is deliberately not published: ticks
  // are a scale the reader scans, while a tooltip reports one exact value, and publishing the
  // default made a currency tooltip read $472.4. The right axis' readings format through `yRight`.
  $effect(() => {
    if (is_right) return;

    const declared = format ?? ctx.yConfig.format;

    if (declared) return ctx.declareFormat(declared);
  });

  /** Each label as drawn, for the chart to size this axis' gutter to the widest. */
  let label_elements: (SVGTextElement | null)[] = $state([]);

  $effect(() => {
    void tick_values;
    void render_value;

    let is_current = true;

    function reportWidest() {
      if (!is_current) return;

      const widths = label_elements.flatMap((element) =>
        element ? [element.getBBox().width] : []
      );

      ctx.reportYLabelWidth(side, Math.max(0, ...widths));
    }

    reportWidest();
    // Measured again once the web font loads, since the fallback font sets a different width.
    document.fonts?.ready.then(reportWidest);

    return () => {
      is_current = false;
    };
  });

  $effect(() => {
    const reported_side = side;

    return () => ctx.reportYLabelWidth(reported_side, 0);
  });

  let tick_values = $derived.by(() => {
    if (is_right) return ctx.yRightTicks;

    const [min, max] = ctx.yScale.domain();
    const range = Math.abs(max - min);

    const values = ctx.yScale.ticks(tick_count);

    // A small integer domain keeps only its whole ticks. d3 labels [0, 2] as 0, 0.5, 1, 1.5, 2, and
    // half a request is not a thing a count chart can report. d3 steps are 1, 2 or 5 times a power
    // of ten, so the whole ticks stay evenly spaced and include both ends.
    if (range > 0 && range <= 10 && Number.isInteger(min) && Number.isInteger(max)) {
      return values.filter((value) => Number.isInteger(value));
    }

    return values;
  });
</script>

<g class="y-axis">
  {#each tick_values as tick, index (tick)}
    {const y = $derived(scale(tick))}
    <g transform="translate(0, {y})">
      {#if grid && !is_right}
        <!-- Zero is solid, every other gridline dashed, so a signed chart shows where it crosses. -->
        <line
          class="stroke-gray-500"
          x1="-3"
          x2={ctx.width}
          y1="0"
          y2="0"
          stroke-dasharray={tick === 0 ? null : "2"}
        />
      {/if}
      {#if is_right}
        <text
          bind:this={label_elements[index]}
          class="fill-gray-700 text-xs"
          x={ctx.width + 3}
          y="0"
          dx="3"
          dy="4"
          text-anchor="start"
        >
          {render_value(tick)}
        </text>
      {:else}
        <text
          bind:this={label_elements[index]}
          class="fill-gray-700 text-xs"
          x="-3"
          y="0"
          dx="-3"
          dy="4"
          text-anchor="end"
        >
          {render_value(tick)}
        </text>
      {/if}
    </g>
  {/each}

  {#if label}
    <text
      class="fill-gray-700 text-xs"
      transform={is_right
        ? `translate(${ctx.width + ctx.padding.right - 4}, ${ctx.height / 2}) rotate(90)`
        : `translate(${4 - ctx.padding.left}, ${ctx.height / 2}) rotate(-90)`}
      text-anchor="middle"
    >
      {label}
    </text>
  {/if}
</g>
