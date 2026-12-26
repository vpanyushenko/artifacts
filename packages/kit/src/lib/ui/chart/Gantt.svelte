<script lang="ts">
  import { getColor, STROKE_COLORS } from "#lib/utils/colors.js";
  import { scaleLinear, scaleTime } from "d3-scale";
  import { timeFormat } from "d3-time-format";
  import AnnotationBadge from "./AnnotationBadge.svelte";
  import { buildAnnotationBadges, clipAnnotationToDomain } from "./annotations.js";
  import { toAccessor } from "./channels.js";
  import type { Channel } from "./channels.js";
  import type { ChartAnnotationItem } from "./chart.d.ts";
  import { max, min } from "./math.js";
  import { addUnits } from "./units.js";

  type GanttItem = {
    label: string;
    start: number | Date;
    end: number | Date;
    color?: string;
    group?: string;
  };

  type Props = {
    data?: any[];
    start?: Channel;
    end?: Channel;
    label?: Channel;
    color?: Channel;
    units?: string;
    showTooltip?: boolean;
    rowHeight?: number;
    barHeight?: number;
    class?: string;
    annotations?: ChartAnnotationItem<Date | number>[];
    onannotationselect?: (annotations: ChartAnnotationItem<Date | number>[]) => void;
  };

  let {
    data = [],
    start,
    end,
    label,
    color,
    units = "",
    showTooltip = true,
    rowHeight = 36,
    barHeight = 12,
    class: classes = "",
    annotations = [],
    onannotationselect
  }: Props = $props();

  let container = $state<HTMLDivElement>();
  let container_width = $state(0);
  let hovering = $state(-1);
  let mouse_x = $state(0);
  let mouse_y = $state(0);

  const PADDING = { top: 4, right: 16, bottom: 24, left: 120 };

  /** Numeric starts stay numeric: a waterfall measured in milliseconds is a legitimate domain. */
  let rows = $derived.by(() => {
    if (start === undefined && end === undefined && label === undefined && color === undefined) {
      return data;
    }

    const read_start = toAccessor(start ?? "start");
    const read_end = toAccessor(end ?? "end");
    const read_label = toAccessor(label ?? "label");
    const read_color = color === undefined ? null : toAccessor(color);

    return data.map((row, index) => ({
      ...row,
      start: read_start(row, index),
      end: read_end(row, index),
      label: String(read_label(row, index) ?? ""),
      color: read_color ? read_color(row, index) : row.color
    }));
  });

  let is_time = $derived(rows.length > 0 && rows[0].start instanceof Date);

  let unique_labels = $derived([...new Set(rows.map((d) => d.label))]);

  let groups = $derived.by(() => {
    const map = new Map();

    rows.forEach((d) => {
      if (!map.has(d.label)) map.set(d.label, []);

      map.get(d.label).push(d);
    });

    return map;
  });

  let min_val = $derived.by(() => {
    if (!rows.length) return 0;

    const m = min(rows, (d) => (is_time ? new Date(d.start).getTime() : Number(d.start)));

    return m === undefined ? 0 : m;
  });

  let max_val = $derived.by(() => {
    if (!rows.length) return 1;

    const m = max(rows, (d) => (is_time ? new Date(d.end).getTime() : Number(d.end)));

    return m === undefined ? 1 : m;
  });

  let inner_width = $derived(Math.max(0, container_width - PADDING.left - PADDING.right));
  let total_height = $derived(PADDING.top + unique_labels.length * rowHeight + PADDING.bottom);

  let x_scale = $derived.by(() => {
    if (is_time) {
      return scaleTime()
        .domain([new Date(min_val), new Date(max_val)])
        .range([0, inner_width]);
    }

    return scaleLinear().domain([min_val, max_val]).range([0, inner_width]);
  });

  let ticks = $derived.by(() => {
    if (inner_width < 400) return x_scale.ticks(4);
    if (inner_width < 700) return x_scale.ticks(6);

    return x_scale.ticks(8);
  });

  const MIN_BADGE_WIDTH = 25;
  let chart_height = $derived(unique_labels.length * rowHeight);

  let annotationFills = $derived.by(() => {
    if (!annotations.length || !inner_width) return [];

    return annotations.flatMap((annotation, index) => {
      const clipped = clipAnnotationToDomain(annotation, min_val, max_val);

      if (!clipped) return [];

      const start = is_time ? new Date(clipped.start) : clipped.start;
      const end = is_time ? new Date(clipped.end) : clipped.end;
      const x = x_scale(start);
      const end_x = x_scale(end);

      return [
        {
          key: annotation.id ?? `${clipped.start}-${clipped.end}-${index}`,
          x,
          width: Math.max(0, end_x - x),
          isPoint: clipped.isPoint,
          isOngoing: clipped.isOngoing
        }
      ];
    });
  });

  let annotationBadges = $derived(
    buildAnnotationBadges({
      annotations,
      domainStart: min_val,
      domainEnd: max_val,
      toPixel: (value) => x_scale(is_time ? new Date(value) : value),
      width: inner_width,
      edgeSpacePx: { left: PADDING.left, right: PADDING.right }
    })
  );

  function formatTick(tick: number | Date) {
    if (is_time && tick instanceof Date) {
      const domain = x_scale.domain();
      const d0 = domain[0] instanceof Date ? domain[0].getTime() : Number(domain[0]);
      const d1 = domain[1] instanceof Date ? domain[1].getTime() : Number(domain[1]);
      const range_ms = d1 - d0;

      if (range_ms < 1000 * 60 * 60 * 2) return timeFormat("%I:%M:%S %p")(tick);
      if (range_ms < 1000 * 60 * 60 * 48) return timeFormat("%I:%M %p")(tick);

      return timeFormat("%b %-d")(tick);
    }

    const n = typeof tick === "number" ? tick : tick.getTime();

    return addUnits(n, units)?.formatted ?? String(tick);
  }

  function getBarX(item: GanttItem) {
    return x_scale(is_time ? new Date(item.start) : Number(item.start));
  }

  function getBarWidth(item: GanttItem) {
    const start = x_scale(is_time ? new Date(item.start) : Number(item.start));
    const end = x_scale(is_time ? new Date(item.end) : Number(item.end));

    return Math.max(3, end - start);
  }

  function getDuration(item: GanttItem) {
    if (is_time) {
      const ms = new Date(item.end).getTime() - new Date(item.start).getTime();

      return addUnits(ms, "ms")?.formatted ?? `${ms}ms`;
    }

    const diff = Number(item.end) - Number(item.start);

    return addUnits(diff, units, { exact: true })?.formatted ?? String(diff);
  }

  function handleMouseMove(event: MouseEvent) {
    if (!container) return;

    const rect = container.getBoundingClientRect();

    mouse_x = event.clientX - rect.left;
    mouse_y = event.clientY - rect.top;
  }
</script>

<div
  class="relative w-full select-none {classes}"
  bind:this={container}
  bind:clientWidth={container_width}
  onmousemove={handleMouseMove}
  role="presentation"
>
  {#if inner_width > 0}
    <svg width={container_width} height={total_height}>
      <g transform="translate({PADDING.left}, {PADDING.top})">
        {#each unique_labels as label, row_index (label)}
          {const y = $derived(row_index * rowHeight)}

          <rect
            x={-PADDING.left}
            {y}
            width={inner_width + PADDING.left + PADDING.right}
            height={rowHeight}
            class={row_index % 2 === 0 ? "fill-gray-100" : "fill-transparent"}
            opacity="0.5"
          />

          <text
            x={-8}
            y={y + rowHeight / 2}
            text-anchor="end"
            dominant-baseline="central"
            class="fill-gray-700 text-xs"
          >
            {label}
          </text>

          <line
            x1="0"
            x2={inner_width}
            y1={y + rowHeight}
            y2={y + rowHeight}
            class="stroke-gray-200"
          />

          {#each groups.get(label) as item, item_index (item)}
            {const flat_index = $derived(rows.indexOf(item))}
            {const bx = $derived(getBarX(item))}
            {const bw = $derived(getBarWidth(item))}
            {const by = $derived(y + (rowHeight - barHeight) / 2)}
            {const color = $derived(getColor(item.color || item.group, row_index))}

            <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <!-- svelte-ignore a11y_mouse_events_have_key_events -->
            <g
              role="presentation"
              onmouseover={() => {
                hovering = flat_index;
              }}
              onmouseleave={() => {
                hovering = -1;
              }}
            >
              <rect
                x={bx}
                y={by}
                width={bw}
                height={barHeight}
                rx="3"
                fill="var(--color-{color}-500)"
                class="transition-opacity duration-100"
                opacity={hovering === -1 || hovering === flat_index ? 0.8 : 0.3}
              />
            </g>
          {/each}
        {/each}

        {#each ticks as tick (tick.valueOf())}
          {const tx = $derived(x_scale(tick))}
          <line
            x1={tx}
            x2={tx}
            y1="0"
            y2={chart_height}
            class="stroke-gray-300"
            style="stroke-dasharray: 2;"
          />
          <text x={tx} y={chart_height + 16} text-anchor="middle" class="fill-gray-600 text-xs">
            {formatTick(tick)}
          </text>
        {/each}

        {#each annotationFills as fill (fill.key)}
          {#if fill.isPoint}
            <line class="stroke-error stroke-2" x1={fill.x} x2={fill.x} y1="0" y2={chart_height} />
            <circle class="fill-error" cx={fill.x} cy="4" r="4" />
          {:else}
            <rect
              class="fill-error opacity-20"
              x={fill.x}
              y="0"
              width={fill.width}
              height={chart_height}
            />
            <line class="stroke-error stroke-2" x1={fill.x} x2={fill.x} y1="0" y2={chart_height} />
            <line
              class="stroke-error stroke-2"
              class:animate-pulse={fill.isOngoing}
              x1={fill.x + fill.width}
              x2={fill.x + fill.width}
              y1="0"
              y2={chart_height}
            />
          {/if}
        {/each}
      </g>
    </svg>

    {#if annotationBadges.length > 0}
      {#each annotationBadges as badge (badge.x1_px)}
        <AnnotationBadge
          annotations={badge.items}
          onselect={onannotationselect}
          isOngoing={badge.isOngoing}
          class="absolute z-30 flex h-5 items-center justify-center rounded-md bg-error ring-1 ring-white"
          style="left: {PADDING.left + badge.x1_px}px; top: 0; width: {badge.width_px}px;"
        >
          {#if badge.width_px > 10}
            <small class="text-center font-mono text-xs text-white">{badge.count}</small>
          {/if}
        </AnnotationBadge>
      {/each}
    {/if}

    {#if hovering > -1 && showTooltip}
      {const item = $derived(rows[hovering])}
      <div
        class="pointer-events-none absolute z-50 rounded-sm bg-background-100 p-3 text-sm text-gray-1000 shadow-lg ring-1 ring-gray-200"
        style="left: {Math.min(mouse_x + 12, container_width - 200)}px; top: {mouse_y - 10}px;"
      >
        <p class="mb-1 font-semibold">{item.label}</p>
        <table class="font-mono text-xs">
          <tbody>
            <tr>
              <td class="pr-3 text-gray-600">start</td>
              <td
                >{is_time
                  ? new Date(item.start).toLocaleTimeString()
                  : addUnits(Number(item.start), units, { exact: true })?.formatted}</td
              >
            </tr>
            <tr>
              <td class="pr-3 text-gray-600">end</td>
              <td
                >{is_time
                  ? new Date(item.end).toLocaleTimeString()
                  : addUnits(Number(item.end), units, { exact: true })?.formatted}</td
              >
            </tr>
            <tr class="border-t border-gray-200">
              <td class="pt-1 pr-3 text-gray-600">duration</td>
              <td class="pt-1 font-semibold">{getDuration(item)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    {/if}
  {/if}
</div>
