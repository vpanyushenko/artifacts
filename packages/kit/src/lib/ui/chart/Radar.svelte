<script lang="ts">
  import { getColor, STROKE_COLORS } from "#lib/utils/colors.js";
  import { quadtree } from "d3-quadtree";
  import { curveCardinalClosed, curveLinearClosed, lineRadial } from "d3-shape";
  import AnnotationBadge from "./AnnotationBadge.svelte";
  import type { ChartAnnotationItem, ChartCurve, ChartMotion } from "./chart.d.ts";
  import { getChartGroup, resolveChartSyncKey } from "./group.svelte.js";
  import ChartLabel from "./Label.svelte";
  import { createChartSpring } from "./motion.svelte.js";
  import { isPointPending } from "./progress.js";
  import {
    getRadarAxisAngle,
    getRadarLabelAnchor,
    RADAR_LABEL_OFFSET_PX,
    resolveRadarLayout,
    resolveRadarMaxWidth
  } from "./radarLayout.js";
  import { createTimeSeriesState } from "./timeseries.svelte.js";
  import TimeSeriesControls from "./TimeSeriesControls.svelte";
  import { addUnits } from "./units.js";

  const component_id = $props.id();
  const gradient_id = `radar-gradient-${component_id}`;

  type Props = {
    motion?: ChartMotion;
    data?: { x: string; y: number; z: string }[];
    timeSeriesData?: { x: Date; y: number; z: string }[];
    colors?: { label: string; color: string }[];
    units?: string;
    label?: string;
    caption?: string;
    showTooltip?: boolean;
    showBrush?: boolean;
    curve?: ChartCurve;
    rings?: number;
    currentIso?: string;
    timezone?: "local" | "utc";
    /** Snapshots at or after this instant are still filling and read "(so far)". */
    incompleteFrom?: Date;
    pendingRanges?: { start: Date; end: Date }[];
    syncKey?: string | false;
    annotations?: ChartAnnotationItem<Date | string>[];
    onannotationselect?: (annotations: ChartAnnotationItem<Date | string>[]) => void;
  };

  let {
    motion = "smooth",
    data = [],
    timeSeriesData = [],
    colors = $bindable([]),
    units = "",
    label = "",
    caption = "",
    showTooltip = true,
    showBrush = true,
    curve = "linear",
    rings = 4,
    currentIso = $bindable(""),
    timezone = "local",
    incompleteFrom,
    pendingRanges,
    syncKey,
    annotations = [],
    onannotationselect
  }: Props = $props();

  const card_group = getChartGroup();
  let sync_key = $derived(resolveChartSyncKey(syncKey, card_group));

  const ts = createTimeSeriesState({
    data: () => timeSeriesData,
    annotations: () => annotations,
    syncKey: () => sync_key,
    timezone: () => timezone
  });
  let playing = $state(false);

  $effect(() => {
    currentIso = ts.timestamp;
  });

  let has_timeseries = $derived(timeSeriesData.length > 0);
  let is_snapshot_incomplete = $derived(
    isPointPending({
      at: ts.timestamp ? new Date(ts.timestamp) : undefined,
      incompleteFrom,
      pendingRanges
    })
  );

  let effective_data = $derived.by(() => {
    if (!has_timeseries) return data;

    const slice = ts.display;

    if (!slice.length) return data;

    return slice.map((d) => ({ x: "Snapshot", y: d.y, z: d.z }));
  });

  const readings = createChartSpring(
    () => ({
      values: effective_data.map((row) => row.y ?? 0),
      maximum: Math.max(1, ...effective_data.map((row) => row.y ?? 0))
    }),
    () => motion,
    { reset: () => JSON.stringify(effective_data.map((row) => [row.x, row.z])) }
  );
  let drawn_data = $derived(
    effective_data.map((row, index) => ({
      ...row,
      y: row.y === null ? 0 : (readings.current.values[index] ?? row.y)
    }))
  );

  let hovering_axis = $state(-1);
  let hovering_series = $state("");

  let plot_width = $state(400);
  let width = $derived(plot_width || 400);

  let axes = $derived([...new Set(effective_data.map((d) => d.z))]);
  let series_names = $derived([...new Set(effective_data.map((d) => d.x))]);

  let max_value = $derived.by(() => {
    const m = readings.current.maximum;

    return m === undefined || m < 1 ? 1 : m;
  });

  let angle_slice = $derived(axes.length > 0 ? (Math.PI * 2) / axes.length : 0);

  let max_width = $derived(resolveRadarMaxWidth({ axes }));
  let layout = $derived(resolveRadarLayout({ width, axes }));
  let radius = $derived(layout.radius);
  let height = $derived(layout.height);
  let cx = $derived(width / 2);
  let cy = $derived(height / 2);

  let curve_fn = $derived(
    curve === "smooth" ? curveCardinalClosed.tension(0.5) : curveLinearClosed
  );

  function getSeriesData(series_name: string) {
    return axes.map((axis) => {
      const point = drawn_data.find((d) => d.x === series_name && d.z === axis);

      return point ? point.y / max_value : 0;
    });
  }

  function generatePath(values: number[]) {
    const points: [number, number][] = values.map((v, i) => [angle_slice * i, v * radius]);

    return lineRadial().curve(curve_fn)(points);
  }

  function getAxisX(index: number, r: number) {
    return r * Math.cos(angle_slice * index - Math.PI / 2);
  }

  function getAxisY(index: number, r: number) {
    return r * Math.sin(angle_slice * index - Math.PI / 2);
  }

  function getLabelAnchor(index: number) {
    return getRadarLabelAnchor(getRadarAxisAngle(index, axes.length));
  }

  type RadarPoint = { x: number; y: number; axis_index: number; series_name: string };

  let points = $derived.by(() => {
    const out: RadarPoint[] = [];

    for (const series_name of series_names) {
      const values = getSeriesData(series_name);

      values.forEach((v, i) => {
        out.push({
          x: getAxisX(i, v * radius),
          y: getAxisY(i, v * radius),
          axis_index: i,
          series_name
        });
      });
    }

    return out;
  });

  let tree = $derived.by(() => {
    if (!points.length) return null;

    return quadtree(
      points,
      (d) => d.x,
      (d) => d.y
    );
  });

  function handleSvgMouseMove(event: MouseEvent & { currentTarget: SVGSVGElement }) {
    if (!tree) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const mx = (event.clientX - rect.left) * (layout.viewWidth / rect.width) + layout.viewX - cx;
    const my = (event.clientY - rect.top) * (height / rect.height) - cy;
    const nearest = tree.find(mx, my, 30);

    if (nearest) {
      hovering_axis = nearest.axis_index;
      hovering_series = nearest.series_name;
    } else {
      hovering_axis = -1;
      hovering_series = "";
    }
  }

  function handleSvgMouseLeave() {
    hovering_axis = -1;
    hovering_series = "";
  }

  // A labelled radar reports through its caption: the hovered axis, else the caller's caption,
  // else the frame on show. A frame still filling reads "(so far)".
  let label_caption = $derived.by(() => {
    const so_far = is_snapshot_incomplete ? " (so far)" : "";

    if (hovering_axis > -1 && showTooltip) return `${axes[hovering_axis]}${so_far}`;
    if (caption) return caption;

    return has_timeseries && ts.timestamp ? `${ts.label}${so_far}` : `${axes.length} axes`;
  });
</script>

<div data-chart="radar" class="flex w-full min-w-0 flex-col">
  {#if label || caption}
    <div class="mb-2 flex w-full min-w-0 items-start gap-2">
      <ChartLabel class="min-w-0 flex-1" {label} caption={label_caption} />
      {#if ts.currentAnnotations.length > 0}
        <AnnotationBadge
          annotations={ts.currentAnnotations}
          onselect={onannotationselect}
          isOngoing={ts.currentAnnotations.some((annotation) => annotation.end == null)}
          class="inline-flex shrink-0 items-center rounded-md bg-error px-2 py-0.5 text-xs text-white ring-1 ring-white"
        >
          {ts.currentAnnotations.length} annotation{ts.currentAnnotations.length > 1 ? "s" : ""}
        </AnnotationBadge>
      {/if}
    </div>
  {:else}
    <div class="flex min-h-10 w-full min-w-0 items-center">
      {#if hovering_axis > -1 && showTooltip}
        {const axis = $derived(axes[hovering_axis])}
        <div
          class="pointer-events-none min-w-0 rounded-sm bg-background-100 p-2 text-sm text-gray-1000"
        >
          <div class="flex min-w-0 flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
            <span class="font-semibold">{axis}</span>
            {#each series_names as s, i (s)}
              {const point = $derived(effective_data.find((d) => d.x === s && d.z === axis))}
              {const key = $derived(colors.find((c) => c.label === s)?.color)}
              {const color = $derived(getColor(key, i))}
              {#if point}
                <div class="flex min-w-0 flex-row items-center gap-1">
                  <div
                    class="h-4 w-4 rounded-full"
                    style="background-color:var(--color-{color}-600)"
                  ></div>
                  <code class="font-mono text-sm font-semibold">
                    {addUnits(point.y, units, { exact: true })?.formatted}
                  </code>
                  <p class="min-w-0 text-sm break-words">{s}</p>
                </div>
              {/if}
            {/each}
            {#if is_snapshot_incomplete}
              <span class="text-gray-700">(so far)</span>
            {/if}
          </div>
        </div>
      {:else if has_timeseries && ts.timestamp}
        <div class="w-full min-w-0 rounded-sm bg-background-100 p-2 text-sm text-gray-1000">
          <div class="flex w-full min-w-0 flex-row flex-wrap items-center gap-x-1 gap-y-0.5">
            <p class="text-sm">
              {axes.length} axes
              <span class="text-gray-600">|</span>
              {ts.label}
              {#if is_snapshot_incomplete}
                <span class="text-gray-700">(so far)</span>
              {/if}
            </p>
            {#if ts.currentAnnotations.length > 0}
              <AnnotationBadge
                annotations={ts.currentAnnotations}
                onselect={onannotationselect}
                isOngoing={ts.currentAnnotations.some((annotation) => annotation.end == null)}
                class="ml-2 inline-flex items-center rounded-md bg-error px-2 py-0.5 text-xs text-white ring-1 ring-white"
              >
                {ts.currentAnnotations.length} annotation{ts.currentAnnotations.length > 1
                  ? "s"
                  : ""}
              </AnnotationBadge>
            {/if}
          </div>
        </div>
      {:else}
        <div class="w-full min-w-0 rounded-sm bg-background-100 p-2 text-sm text-gray-1000">
          <div class="flex w-full min-w-0 flex-row flex-wrap items-center gap-x-1 gap-y-0.5">
            <p class="text-sm">{axes.length} axes, {series_names.length} series</p>
          </div>
        </div>
      {/if}
    </div>
  {/if}

  <div data-chart-plot-viewport class="w-full min-w-0 overflow-x-auto overscroll-x-contain">
    <div
      data-chart-plot
      class="mx-auto w-full min-w-[18.75rem]"
      style="max-width: {max_width}px"
      bind:clientWidth={plot_width}
    >
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <svg
        width={layout.viewWidth}
        {height}
        viewBox="{layout.viewX} 0 {layout.viewWidth} {height}"
        class="block h-auto w-full"
        onmousemove={handleSvgMouseMove}
        onmouseleave={handleSvgMouseLeave}
      >
        <g transform="translate({cx}, {cy})">
          {#each Array(rings) as _, i (i)}
            {const r = $derived((radius / rings) * (i + 1))}
            <circle
              {r}
              class="fill-none stroke-gray-300"
              stroke-dasharray={i < rings - 1 ? "2,2" : "0"}
            />
          {/each}

          {#each axes as axis, i (axis)}
            <line
              x1="0"
              y1="0"
              x2={getAxisX(i, radius)}
              y2={getAxisY(i, radius)}
              class="stroke-gray-300"
            />
            <text
              x={getAxisX(i, radius + RADAR_LABEL_OFFSET_PX)}
              y={getAxisY(i, radius + RADAR_LABEL_OFFSET_PX)}
              text-anchor={getLabelAnchor(i)}
              dominant-baseline="central"
              class="fill-gray-700 text-xs"
            >
              {axis}
            </text>
          {/each}

          {#each series_names as series_name, si (series_name)}
            {const values = $derived(getSeriesData(series_name))}
            {const key = $derived(colors.find((c) => c.label === series_name)?.color)}
            {const color = $derived(getColor(key, si))}

            <defs>
              <radialGradient id="{gradient_id}-{si}" cx="50%" cy="50%" r="50%">
                <stop offset="0%" style="stop-color:var(--color-{color}-600);stop-opacity:.4" />
                <stop offset="100%" style="stop-color:var(--color-{color}-600);stop-opacity:.1" />
              </radialGradient>
            </defs>

            <path
              d={generatePath(values)}
              fill="url(#{gradient_id}-{si})"
              class="{STROKE_COLORS[color]} pointer-events-none stroke-2"
              class:opacity-100={!hovering_series || hovering_series === series_name}
              class:opacity-30={hovering_series && hovering_series !== series_name}
            />

            {#each values as v, i (axes[i])}
              {const is_hovered = $derived(hovering_series === series_name && hovering_axis === i)}
              <circle
                cx={getAxisX(i, v * radius)}
                cy={getAxisY(i, v * radius)}
                r={is_hovered ? 6 : 4}
                class="fill-background-100 {STROKE_COLORS[color]} pointer-events-none stroke-2"
                class:opacity-100={!hovering_series || hovering_series === series_name}
                class:opacity-30={hovering_series && hovering_series !== series_name}
              />
            {/each}
          {/each}
        </g>
      </svg>
    </div>
  </div>

  {#if has_timeseries && showBrush}
    <TimeSeriesControls
      {motion}
      bind:timestampIndex={ts.timestampIndex}
      bind:isPlaying={playing}
      uniqueTimestamps={ts.uniqueTimestamps}
      syncKey={sync_key}
      {annotations}
      {timezone}
    />
  {/if}
</div>
