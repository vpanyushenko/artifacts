<script lang="ts">
  import { getColor } from "#lib/utils/colors.js";
  import { extent } from "d3-array";
  import { format } from "d3-format";
  import { quadtree } from "d3-quadtree";
  import { scaleLinear } from "d3-scale";
  import { onDestroy, onMount } from "svelte";
  import { resolveShownLabel, toAccessor } from "./channels.js";
  import type { Channel } from "./channels.js";
  import { addUnits } from "./units.js";

  type ScatterPoint = { x: number; y: number; z: string; r?: number };

  /**
   * Domain bounds mirror the cartesian Chart's API: a provided bound replaces the data-derived one,
   * and with no data the axes fall back to the provided bounds instead of [0, 1]. Scatter axes are
   * numeric, so the x bounds also accept a Date and coerce to its epoch value.
   */
  type Props = {
    data?: any[];
    x?: Channel;
    y?: Channel;
    z?: Channel;
    /**
     * The label each series shows, keyed by its `z`. Series are told apart by `z`, so two that
     * share a label stay two series; a `z` with no entry shows itself.
     */
    seriesLabels?: Record<string, string>;
    r?: Channel;
    colors?: { label: string; color: string }[];
    /** The unit both values read in, where xUnits or yUnits gives none. */
    units?: string;
    /** The x value's unit in the tooltip, such as "ms". Default is `units` */
    xUnits?: string;
    /** The y value's unit in the tooltip, such as "%". Default is `units` */
    yUnits?: string;
    xLabel?: string;
    yLabel?: string;
    /** The tooltip's name for a point's size, its `r`. Default is `"size"` */
    rLabel?: string;
    showTooltip?: boolean;
    showBrush?: boolean;
    pointRadius?: number;
    minRadius?: number;
    maxRadius?: number;
    xMin?: Date | number;
    xMax?: Date | number;
    yMin?: number;
    yMax?: number;
    class?: string;
    height?: string;
    onbrush?: (bounds: { x1: number; x2: number; y1: number; y2: number }) => void;
  };

  let {
    data = [],
    x,
    y,
    z,
    seriesLabels,
    r,
    colors = $bindable([]),
    units = "",
    xUnits = undefined,
    yUnits = undefined,
    xLabel = "",
    yLabel = "",
    rLabel = "size",
    showTooltip = true,
    showBrush = false,
    pointRadius = 5,
    minRadius = 3,
    maxRadius = 20,
    xMin,
    xMax,
    yMin,
    yMax,
    class: classes = "",
    height = "h-96",
    onbrush
  }: Props = $props();

  const PADDING = { top: 8, right: 16, bottom: 28, left: 48 };
  const fmt = format("~s");

  let container = $state<HTMLDivElement>();
  let container_width = $state(0);
  let container_height = $state(0);
  let observer: ResizeObserver | undefined;

  let hover_point: ScatterPoint | null = $state(null);
  let hover_visible = $state(false);
  let tooltip_x = $state(0);
  let tooltip_y = $state(0);
  let tooltip_width = $state(0);
  let tooltip_height = $state(0);

  // The tooltip sits right of the pointer and a little above it; where the chart has no room on the
  // right it goes to the pointer's left, and it never leaves the chart at the bottom or either side.
  const TOOLTIP_GAP_PX = 16;
  const TOOLTIP_RISE_PX = 10;

  let tooltip_left = $derived.by(() => {
    const on_right = tooltip_x + TOOLTIP_GAP_PX;

    if (on_right + tooltip_width <= container_width) return on_right;

    const on_left = tooltip_x - TOOLTIP_GAP_PX - tooltip_width;

    return Math.max(0, on_left >= 0 ? on_left : container_width - tooltip_width);
  });
  let tooltip_top = $derived(
    Math.max(0, Math.min(tooltip_y - TOOLTIP_RISE_PX, container_height - tooltip_height))
  );

  let brushing = $state(false);
  let brush_origin = $state({ x: 0, y: 0 });
  let brush_current = $state({ x: 0, y: 0 });

  onMount(() => {
    if (!container) return;

    observer = new ResizeObserver(() => {
      if (container) {
        container_width = container.clientWidth;
        container_height = container.clientHeight;
      }
    });

    observer.observe(container);
  });

  onDestroy(() => observer?.disconnect());

  let inner_width = $derived(Math.max(0, container_width - PADDING.left - PADDING.right));
  let inner_height = $derived(Math.max(0, container_height - PADDING.top - PADDING.bottom));

  function toNumericBound(value: Date | number | undefined) {
    if (value instanceof Date) return value.getTime();

    return typeof value === "number" ? value : undefined;
  }

  /** `x` stays numeric: a scatter plots latency against payload size as often as against time. */
  let rows = $derived.by(() => {
    if (x === undefined && y === undefined && z === undefined && r === undefined) return data;

    const read_x = toAccessor(x ?? "x");
    const read_y = toAccessor(y ?? "y");
    const read_z = toAccessor(z ?? "z");
    const read_r = r === undefined ? null : toAccessor(r);

    return data.map((row, index) => ({
      ...row,
      x: read_x(row, index),
      y: read_y(row, index),
      // Stringified because `colors` is keyed by label: a numeric z stays a number otherwise and
      // never matches a pinned entry.
      z: String(read_z(row, index) ?? ""),
      r: read_r ? read_r(row, index) : row.r
    }));
  });

  /**
   * Provided bound replaces the data-derived one; with no data a single-sided bound anchors both
   * ends, and the pair is ordered so the domain can never reverse — mirroring the cartesian Chart's
   * empty-data fallback.
   */
  function resolveDomain(
    bound_min: number | undefined,
    bound_max: number | undefined,
    [data_min, data_max]: [number | undefined, number | undefined]
  ): [number, number] {
    const domain_min = bound_min ?? data_min ?? bound_max ?? 0;
    const domain_max = bound_max ?? data_max ?? bound_min ?? 1;

    return domain_min <= domain_max ? [domain_min, domain_max] : [domain_max, domain_min];
  }

  let x_scale = $derived.by(() => {
    return scaleLinear()
      .domain(
        resolveDomain(
          toNumericBound(xMin),
          toNumericBound(xMax),
          extent(rows, (d) => d.x)
        )
      )
      .nice()
      .range([0, inner_width]);
  });

  let y_scale = $derived.by(() => {
    return scaleLinear()
      .domain(
        resolveDomain(
          yMin,
          yMax,
          extent(rows, (d) => d.y)
        )
      )
      .nice()
      .range([inner_height, 0]);
  });

  let has_radius = $derived(rows.some((d) => d.r != null));

  let r_scale = $derived.by(() => {
    if (!has_radius) return () => pointRadius;

    const [min, max] = extent(
      rows.filter((d) => d.r != null),
      (d) => d.r
    );

    if (min == null || max == null || min === max) return () => (minRadius + maxRadius) / 2;

    return scaleLinear().domain([min, max]).range([minRadius, maxRadius]).clamp(true);
  });

  let series_names = $derived([...new Set(rows.map((d) => d.z))]);

  let tree = $derived.by(() => {
    if (!inner_width || !inner_height || !rows.length) return null;

    return quadtree(
      rows,
      (d) => x_scale(d.x),
      (d) => y_scale(d.y)
    );
  });

  let x_ticks = $derived(x_scale.ticks(Math.max(2, Math.floor(inner_width / 80))));
  let y_ticks = $derived(y_scale.ticks(4));

  function handleMouseMove(event: MouseEvent) {
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const mx = event.clientX - rect.left - PADDING.left;
    const my = event.clientY - rect.top - PADDING.top;

    if (brushing) {
      brush_current = {
        x: Math.max(0, Math.min(inner_width, mx)),
        y: Math.max(0, Math.min(inner_height, my))
      };

      return;
    }

    tooltip_x = event.clientX - rect.left;
    tooltip_y = event.clientY - rect.top;

    if (tree) {
      const nearest = tree.find(mx, my, 50);

      if (nearest) {
        hover_point = nearest;
        hover_visible = true;
      } else {
        hover_visible = false;
      }
    }
  }

  function handleMouseDown(event: MouseEvent) {
    if (!showBrush || !container) return;

    const rect = container.getBoundingClientRect();
    const mx = event.clientX - rect.left - PADDING.left;
    const my = event.clientY - rect.top - PADDING.top;

    brushing = true;
    brush_origin = {
      x: Math.max(0, Math.min(inner_width, mx)),
      y: Math.max(0, Math.min(inner_height, my))
    };

    brush_current = { ...brush_origin };
  }

  function handleMouseUp() {
    if (!brushing) return;

    brushing = false;

    const min_x = Math.min(brush_origin.x, brush_current.x);
    const max_x = Math.max(brush_origin.x, brush_current.x);
    const min_y = Math.min(brush_origin.y, brush_current.y);
    const max_y = Math.max(brush_origin.y, brush_current.y);

    if (max_x - min_x < 10 || max_y - min_y < 10) return;

    onbrush?.({
      x1: x_scale.invert(min_x),
      x2: x_scale.invert(max_x),
      y1: y_scale.invert(max_y),
      y2: y_scale.invert(min_y)
    });
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape" && brushing) {
      brushing = false;
    }
  }

  function getSeriesColor(z: string, index: number) {
    const key = colors.find((c) => c.label === z)?.color;

    return getColor(key, index);
  }
</script>

<svelte:window onkeydown={handleKeyDown} />

<div
  class="relative w-full cursor-crosshair select-none {height} {classes}"
  bind:this={container}
  role="presentation"
  onmousemove={handleMouseMove}
  onmousedown={handleMouseDown}
  onmouseup={handleMouseUp}
  onmouseenter={() => {
    hover_visible = false;
  }}
  onmouseleave={() => {
    hover_visible = false;

    if (brushing) handleMouseUp();
  }}
>
  {#if inner_width > 0 && inner_height > 0}
    <svg width={container_width} height={container_height} style="overflow: visible;">
      <g transform="translate({PADDING.left}, {PADDING.top})">
        {#each y_ticks as tick (tick)}
          <line
            x1={0}
            x2={inner_width}
            y1={y_scale(tick)}
            y2={y_scale(tick)}
            class="stroke-gray-200"
            style={tick === 0 ? "stroke-dasharray: none;" : "stroke-dasharray: 2;"}
          />
          <text class="fill-gray-500 text-[10px]" x={-8} y={y_scale(tick) + 3} text-anchor="end"
            >{fmt(tick)}</text
          >
        {/each}

        {#each x_ticks as tick (tick)}
          <line
            x1={x_scale(tick)}
            x2={x_scale(tick)}
            y1={0}
            y2={inner_height}
            class="stroke-gray-200"
            style="stroke-dasharray: 2;"
          />
          <text
            class="fill-gray-500 text-[10px]"
            x={x_scale(tick)}
            y={inner_height + 16}
            text-anchor="middle">{fmt(tick)}</text
          >
        {/each}

        {#if xLabel}
          <text
            class="fill-gray-600 text-[11px]"
            x={inner_width / 2}
            y={inner_height + 26}
            text-anchor="middle">{xLabel}</text
          >
        {/if}

        {#each series_names as series_name, series_index (series_name)}
          {const color = $derived(getSeriesColor(series_name, series_index))}
          {#each rows.filter((d) => d.z === series_name) as point (point)}
            <circle
              cx={x_scale(point.x)}
              cy={y_scale(point.y)}
              r={r_scale(point.r ?? 0)}
              style="fill: var(--color-{color}-500); stroke: var(--color-{color}-600);"
              class="fill-opacity-60 stroke-1"
            />
          {/each}
        {/each}

        {#if hover_visible && hover_point}
          {const hx = $derived(x_scale(hover_point.x))}
          {const hy = $derived(y_scale(hover_point.y))}
          <line
            x1={hx}
            x2={hx}
            y1={0}
            y2={inner_height}
            class="stroke-gray-400"
            style="stroke-dasharray: 4;"
          />
          <line
            x1={0}
            x2={inner_width}
            y1={hy}
            y2={hy}
            class="stroke-gray-400"
            style="stroke-dasharray: 4;"
          />

          {const si = $derived(series_names.indexOf(hover_point.z))}
          {const hc = $derived(getSeriesColor(hover_point.z, si))}
          <circle
            cx={hx}
            cy={hy}
            r={r_scale(hover_point.r ?? 0) + 2}
            style="fill: var(--color-{hc}-500); stroke: var(--color-{hc}-700);"
            class="fill-opacity-90 stroke-2"
          />
        {/if}
      </g>
    </svg>

    {#if hover_visible && hover_point && showTooltip}
      <div
        class="pointer-events-none absolute z-50 rounded-sm bg-background-100 p-2 text-sm whitespace-nowrap text-gray-1000 shadow-lg"
        style:left={`${tooltip_left}px`}
        style:top={`${tooltip_top}px`}
        bind:clientWidth={tooltip_width}
        bind:clientHeight={tooltip_height}
        data-tg-scatter-tooltip
      >
        {#if hover_point}
          {const si = $derived(series_names.indexOf(hover_point.z))}
          {const hc = $derived(getSeriesColor(hover_point.z, si))}
          <div class="flex items-center gap-1.5 text-xs">
            <div class="h-2.5 w-2.5 rounded-full" style="background: var(--color-{hc}-500);"></div>
            <span class="font-medium">{resolveShownLabel(seriesLabels, hover_point.z)}</span>
          </div>
          <div class="space-y-0.5 mt-1 text-xs">
            <div class="flex justify-between gap-4">
              <span class="text-gray-600">{xLabel || "x"}</span>
              <code class="font-semibold"
                >{(xUnits ?? units)
                  ? addUnits(hover_point.x, xUnits ?? units, { exact: true })?.formatted
                  : hover_point.x.toFixed(1)}</code
              >
            </div>
            <div class="flex justify-between gap-4">
              <span class="text-gray-600">{yLabel || "y"}</span>
              <code class="font-semibold"
                >{(yUnits ?? units)
                  ? addUnits(hover_point.y, yUnits ?? units, { exact: true })?.formatted
                  : hover_point.y.toFixed(1)}</code
              >
            </div>
            {#if hover_point.r != null}
              <div class="flex justify-between gap-4">
                <span class="text-gray-600">{rLabel}</span>
                <code class="font-semibold">{hover_point.r.toFixed(1)}</code>
              </div>
            {/if}
          </div>
        {/if}
      </div>
    {/if}

    {#if brushing}
      {const min_x = $derived(Math.min(brush_origin.x, brush_current.x))}
      {const max_x = $derived(Math.max(brush_origin.x, brush_current.x))}
      {const min_y = $derived(Math.min(brush_origin.y, brush_current.y))}
      {const max_y = $derived(Math.max(brush_origin.y, brush_current.y))}
      {#if max_x - min_x > 2 || max_y - min_y > 2}
        <div
          class="pointer-events-none absolute bg-primary opacity-20"
          style="left: {PADDING.left + min_x}px; top: {PADDING.top + min_y}px; width: {max_x -
            min_x}px; height: {max_y - min_y}px;"
        ></div>
        <div
          class="pointer-events-none absolute border border-primary"
          style="left: {PADDING.left + min_x}px; top: {PADDING.top + min_y}px; width: {max_x -
            min_x}px; height: {max_y - min_y}px;"
        ></div>
      {/if}
    {/if}
  {/if}
</div>
