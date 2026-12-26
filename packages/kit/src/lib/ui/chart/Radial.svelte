<script lang="ts">
  import { getColor, STROKE_COLORS } from "#lib/utils/colors.js";
  import { arc, pie } from "d3-shape";
  import type { DefaultArcObject } from "d3-shape";
  import AnnotationBadge from "./AnnotationBadge.svelte";
  import { normalizeRows, resolveShownLabel } from "./channels.js";
  import type { RadialChartProps } from "./chart.js";
  import { getChartGroup, resolveChartSyncKey } from "./group.svelte.js";
  import { addUnits } from "./index";
  import ChartLabel from "./Label.svelte";
  import { createChartSpring } from "./motion.svelte.js";
  import { isPointPending } from "./progress.js";
  import { createTimeSeriesState } from "./timeseries.svelte.js";
  import TimeSeriesControls from "./TimeSeriesControls.svelte";

  const component_id = $props.id();
  const gradient_id = `radial-gradient-${component_id}`;

  let {
    motion = "smooth",
    data = $bindable([]),
    children,
    x,
    y,
    z,
    seriesLabels,
    size = 400,
    label = "",
    caption = "",
    showBrush = true,
    showTooltip = true,
    colors = $bindable([]),
    timezone = $bindable("local"),
    incompleteFrom,
    pendingRanges,
    units = $bindable(""),
    isPlaying = $bindable(false),
    currentIso = $bindable(""),
    syncKey,
    annotations = [],
    onannotationselect
  }: RadialChartProps = $props();

  let hovering_index = $state(-1);
  let selected_index = $state(-1);
  let active_index = $derived(hovering_index > -1 ? hovering_index : selected_index);

  let rows = $derived(normalizeRows({ data, x, y, z }));

  const card_group = getChartGroup();
  let sync_key = $derived(resolveChartSyncKey(syncKey, card_group));

  const ts = createTimeSeriesState({
    data: () => rows,
    annotations: () => annotations,
    syncKey: () => sync_key,
    timezone: () => timezone
  });

  $effect(() => {
    currentIso = ts.timestamp;
  });

  const width = 400;
  const height = 330;

  type DataPoint = {
    /** Date value */
    x: Date;
    /** Numeric value used for arc size */
    y: number;
    /** Additional metadata (e.g., "Size: Small | Store: London") */
    z: string;
  };

  type ArcDatum = {
    /** The original data point */
    data: DataPoint;
    /** End angle of the arc in radians */
    endAngle: number;
    /** Index of the arc in the array */
    index: number;
    /** Padding angle between arcs */
    padAngle: number;
    /** Start angle of the arc in radians */
    startAngle: number;
    /** The calculated value for the arc (from data.y) */
    value: number;
    /** Optional inner radius for compatibility */
    innerRadius?: number | Function;
    /** Optional outer radius for compatibility */
    outerRadius?: number | Function;
  };

  /**
   * Creates a default arc object compatible with the arc generator
   *
   * @returns A default arc object
   */
  function createEmptyArc(): DefaultArcObject {
    //@ts-expect-error - D3's arc function works with just angles at runtime
    return {
      startAngle: 0,
      endAngle: 2 * Math.PI,
      padAngle: 0
    };
  }

  /**
   * Adapts ArcDatum to the shape expected by arcPath
   *
   * @param datum The datum from the pie generator
   * @returns - An object compatible with arc generator
   */
  function adaptArcData(datum: ArcDatum): DefaultArcObject {
    //@ts-expect-error - D3's arc function works with just angles at runtime
    return {
      startAngle: datum.startAngle,
      endAngle: datum.endAngle,
      padAngle: datum.padAngle || 0
    };
  }

  /**
   * Calculates the centroid of an arc for label positioning
   *
   * @param slice The arc datum to calculate centroid for
   * @returns A string in the format "translate(x,y)" for use in SVG transform
   */
  function getArcLabelTransform(slice: ArcDatum): string {
    // @ts-ignore: centroid method exists at runtime
    const [x, y] = arcLabel.centroid(slice);

    return `translate(${x}, ${y})`;
  }

  const chart = pie()
    .sort(null)
    //@ts-ignore
    .value((d) => d.y);

  const arcPath = arc()
    //Setting to 100 makes a donut chart
    .innerRadius(0)
    .outerRadius(Math.min(width, height) / 2 - 1);

  //@ts-ignore
  const labelRadius = arcPath.outerRadius()() * 0.8;

  /** A separate arc generator for labels. */
  const arcLabel = arc().innerRadius(labelRadius).outerRadius(labelRadius);

  const readings = createChartSpring(
    () => ts.display.map((row) => row.y ?? 0),
    () => motion,
    { reset: () => JSON.stringify(ts.display.map((row) => row.z)) }
  );
  let display = $derived(
    ts.display.map((row, index) => ({
      ...row,
      y: row.y === null ? 0 : (readings.current[index] ?? row.y)
    }))
  );
  //@ts-ignore
  const arcs: ArcDatum[] = $derived(chart(display));

  // Segments that are all zero are still segments, so `arcs` is non-empty and d3 hands back wedges
  // whose start and end angles are equal. Those render as a hairline at 12 o'clock rather than
  // nothing, which reads as a broken chart instead of an empty one. Treat "no arcs" and "arcs that
  // sum to zero" as the same empty state.
  const total_value = $derived(ts.display.reduce((acc, d) => acc + (d.y || 0), 0));
  const is_empty = $derived(arcs.length === 0 || total_value === 0);
  const is_snapshot_incomplete = $derived(
    isPointPending({
      at: ts.timestamp ? new Date(ts.timestamp) : undefined,
      incompleteFrom,
      pendingRanges
    })
  );

  // A labelled radial reports through its caption: the hovered slice, else the caller's caption,
  // else the total for the frame on show. A frame still filling reads "(so far)".
  let label_caption = $derived.by(() => {
    const so_far = is_snapshot_incomplete ? " (so far)" : "";
    const slice = active_index > -1 && showTooltip ? ts.display[active_index] : null;

    if (slice) {
      return `${resolveShownLabel(seriesLabels, slice.z)} · ${addUnits(slice.y || 0, units, { exact: true })?.formatted}${so_far}`;
    }

    if (caption) return caption;

    const total = `${addUnits(total_value, units, { exact: true })?.formatted} total`;
    const frame = ts.uniqueTimestamps.length > 1 && ts.timestamp ? `${total} · ${ts.label}` : total;

    return `${frame}${so_far}`;
  });
</script>

<div data-chart="radial" class="js-tglow-chart flex w-full min-w-0 flex-col select-none">
  <div class="pie w-full min-w-0">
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
        {#if active_index > -1 && showTooltip === true}
          {const slice = $derived(ts.display[active_index])}
          {const key = $derived(colors.find((c) => c.label === slice?.z)?.color)}
          {const color = $derived(
            slice?.z?.endsWith("Compressed Series") ? "gray" : getColor(key, active_index)
          )}

          <div
            class="pointer-events-none min-w-0 rounded-sm bg-background-100 p-2 text-sm text-gray-1000"
          >
            <div class="flex min-w-0 flex-row flex-wrap items-center gap-x-1 gap-y-0.5">
              <div
                class="h-4 w-4 rounded-full"
                style="background-color:var(--color-{color}-600)"
              ></div>
              <code class="font-mono text-sm font-semibold">
                {addUnits(slice?.y || 0, units, { exact: true })?.formatted}
              </code>
              <p class="min-w-0 text-sm break-words">
                {slice ? resolveShownLabel(seriesLabels, slice.z) : ""}
              </p>
              {#if is_snapshot_incomplete}
                <p class="text-sm text-gray-700">(so far)</p>
              {/if}
              {#if selected_index > -1}
                <span class="flex-1"></span>
                <button
                  class="cursor-pointer rounded-md px-2 py-0.5 text-xs text-gray-700 hover:bg-hover focus-visible:ring-focus focus-visible:ring-primary focus-visible:outline-hidden active:scale-95"
                  onclick={() => {
                    selected_index = -1;
                  }}
                >
                  Clear
                </button>
              {/if}
            </div>
          </div>
        {:else}
          {const total = $derived(ts.display.reduce((acc, d) => acc + (d.y ?? 0), 0))}
          {const total_formatted = $derived(addUnits(total, units, { exact: true })?.formatted)}
          <div class="w-full min-w-0 rounded-sm bg-background-100 p-2 text-sm text-gray-1000">
            <div class="flex w-full min-w-0 flex-row flex-wrap items-center gap-x-1 gap-y-0.5">
              <code class="pt-[2px] font-mono text-sm font-semibold"> {total_formatted} </code>
              <p class="min-w-0 text-sm">Total Across All Segments</p>
              {#if ts.uniqueTimestamps.length > 1 && ts.timestamp}
                <span class="text-gray-600">|</span>
                <p class="text-sm text-gray-700">{ts.label}</p>
              {/if}
              {#if is_snapshot_incomplete}
                <p class="text-sm text-gray-700">(so far)</p>
              {/if}
              {#if ts.currentAnnotations.length > 0}
                <span class="flex-1"></span>
                <AnnotationBadge
                  annotations={ts.currentAnnotations}
                  onselect={onannotationselect}
                  isOngoing={ts.currentAnnotations.some((annotation) => annotation.end == null)}
                  class="flex items-center rounded-md bg-error px-2 py-0.5 text-xs text-white ring-1 ring-white"
                >
                  {ts.currentAnnotations.length} annotation{ts.currentAnnotations.length > 1
                    ? "s"
                    : ""}
                </AnnotationBadge>
              {/if}
            </div>
          </div>
        {/if}
      </div>
    {/if}

    <div data-chart-plot-viewport class="w-full min-w-0 overflow-x-auto overscroll-x-contain">
      <div
        data-chart-plot
        class="mx-auto w-full"
        style:max-width="{size}px"
        style:min-width="min(15rem, {size}px)"
      >
        <svg
          {width}
          {height}
          viewBox="{-width / 2}, {-height / 2}, {width}, {height}"
          class="block h-auto w-full"
        >
          <defs>
            {#each arcs as slice, index (index)}
              {const key = $derived(colors.find((c) => c.label === slice.data.z)?.color)}
              {const color = $derived(getColor(key, index))}
              <radialGradient
                id="{gradient_id}-{index}"
                gradientUnits="userSpaceOnUse"
                cx="0"
                cy="0"
                r={Math.min(width, height) / 2}
              >
                <stop
                  offset="0%"
                  style="stop-color:var(--color-{slice.data.z.endsWith('Compressed Series')
                    ? 'gray'
                    : color}-600);stop-opacity:.7"
                />
                <stop
                  offset="50%"
                  style="stop-color:var(--color-{slice.data.z.endsWith('Compressed Series')
                    ? 'gray'
                    : color}-600);stop-opacity:.5"
                />
                <stop
                  offset="75%"
                  style="stop-color:var(--color-{slice.data.z.endsWith('Compressed Series')
                    ? 'gray'
                    : color}-600);stop-opacity:.35"
                />
                <stop
                  offset="100%"
                  style="stop-color:var(--color-{slice.data.z.endsWith('Compressed Series')
                    ? 'gray'
                    : color}-600);stop-opacity:.10"
                />
              </radialGradient>
            {/each}

            <!-- Add gradient for empty state -->
            <radialGradient
              id="{gradient_id}-empty"
              gradientUnits="userSpaceOnUse"
              cx="0"
              cy="0"
              r={Math.min(width, height) / 2}
            >
              <stop offset="0%" style="stop-color:var(--color-gray-600);stop-opacity:.7" />
              <stop offset="50%" style="stop-color:var(--color-gray-600);stop-opacity:.5" />
              <stop offset="75%" style="stop-color:var(--color-gray-600);stop-opacity:.35" />
              <stop offset="100%" style="stop-color:var(--color-gray-600);stop-opacity:.10" />
            </radialGradient>
          </defs>

          <g
            role="group"
            class="data"
            onmouseleave={() => {
              hovering_index = -1;
            }}
          >
            {#if is_empty}
              <text text-anchor="middle" class="fill-gray-900 text-sm"> No data available </text>
              <!-- Dashed so the ring reads as an empty placeholder rather than a real single-series
                   slice, while still showing where the chart sits. -->
              <path
                d={arcPath(createEmptyArc())}
                fill="url(#{gradient_id}-empty)"
                class="stroke-gray-400 stroke-2 [stroke-dasharray:6_5]"
              />
            {:else}
              {#each arcs as slice, index (index)}
                {const key = $derived(colors.find((c) => c.label === slice.data.z)?.color)}
                {const color = $derived(
                  slice.data.z.endsWith("Compressed Series") ? "gray" : getColor(key, index)
                )}

                <!-- Add each pie-slice with centered gradient -->
                <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
                <g
                  role="group"
                  class="group ring-0 outline-hidden focus:border-0"
                  tabindex="0"
                  onmouseover={() => {
                    hovering_index = index;
                  }}
                  onfocus={() => {
                    hovering_index = index;
                  }}
                  onclick={() => {
                    selected_index = selected_index === index ? -1 : index;
                  }}
                  onkeydown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      selected_index = selected_index === index ? -1 : index;
                    }
                  }}
                  onmousedown={() => {
                    hovering_index = index;
                  }}
                  onmouseleave={() => {
                    hovering_index = -1;
                  }}
                  onblur={() => {
                    hovering_index = -1;
                  }}
                >
                  <path
                    d={arcPath(adaptArcData(slice))}
                    fill="url(#{gradient_id}-{index})"
                    class={`${color !== "gray" ? STROKE_COLORS[color] : "stroke-gray-500"} stroke-2`}
                    class:opacity-100={selected_index === index}
                    class:opacity-30={selected_index > -1 && selected_index !== index}
                    class:opacity-70={selected_index === -1}
                  />

                  {#if slice?.endAngle - slice?.startAngle > 0.25}
                    <text
                      class="fill-gray-900 text-sm"
                      text-anchor="middle"
                      transform={getArcLabelTransform(slice)}
                    >
                      {addUnits(ts.display[index]?.y ?? 0, units, { exact: true })?.formatted}
                    </text>
                  {/if}
                </g>
              {/each}
            {/if}
          </g>
        </svg>
      </div>
    </div>
    {#if showBrush}
      <TimeSeriesControls
        {motion}
        bind:timestampIndex={ts.timestampIndex}
        bind:isPlaying
        uniqueTimestamps={ts.uniqueTimestamps}
        syncKey={sync_key}
        {annotations}
        {timezone}
      />
    {/if}
  </div>
</div>
