<script lang="ts">
  import { getColor } from "#lib/utils/colors.js";
  import type { Color } from "#lib/utils/types.d.ts";
  import AnnotationBadge from "./AnnotationBadge.svelte";
  import ChartAxisX from "./AxisX.svelte";
  import ChartAxisY from "./AxisY.svelte";
  import {
    describeBreakdown,
    fillBreakdownFrame,
    measureBreakdownRange,
    rankBreakdownMembers,
    resolveBreakdownColumnDomain,
    resolveBreakdownOrientation
  } from "./breakdown.js";
  import type { BreakdownRow, BreakdownSeriesRow } from "./breakdown.js";
  import BreakdownBars from "./BreakdownBars.svelte";
  import { normalizeRows } from "./channels.js";
  import type { BreakdownChartProps } from "./chart.js";
  import ChartCartesian from "./Chart.svelte";
  import ChartColumn from "./Column.svelte";
  import type { ChartAxisConfig } from "./context.svelte.js";
  import { getChartGroup, resolveChartSyncKey } from "./group.svelte.js";
  import ChartLabel from "./Label.svelte";
  import { createChartSpring } from "./motion.svelte.js";
  import { SERIES_COLORS, seriesColor } from "./palette.js";
  import { isPointPending } from "./progress.js";
  import { createTimeSeriesState } from "./timeseries.svelte.js";
  import TimeSeriesControls from "./TimeSeriesControls.svelte";

  /**
   * One bar per group, for the frame on show. It takes the pie's rows (one reading per group `z` per
   * frame `x`), scrubs frames with the pie's time strip, and decides which groups it draws once over
   * the whole range. A group is its `z`; `seriesLabels` names it. Orientation follows `order` unless
   * given: natural order belongs to an ordinal axis (columns on the cartesian container's band
   * scale), every other order to a ranked list (bars).
   */
  let {
    data,
    x,
    y,
    z,
    seriesLabels,
    order = "value",
    orientation,
    maxSeries = 10,
    otherLabel = "Other",
    otherSeries,
    units = "",
    colorMode = "single",
    color = "blue",
    colors = $bindable([]),
    label = "",
    caption = "",
    labelEvery = 1,
    height = 200,
    visibleRows,
    barScale = "largest",
    showBrush = true,
    showTooltip = true,
    isPlaying = $bindable(false),
    currentIso = $bindable(""),
    timezone = $bindable("local"),
    incompleteFrom,
    pendingRanges,
    syncKey,
    annotations = [],
    onannotationselect,
    motion = "smooth"
  }: BreakdownChartProps = $props();

  // Read through the channels every time, defaults included, so rows whose `x` is an ISO string
  // reach the time-series state as Dates and a non-numeric `y` as a gap.
  let rows: BreakdownSeriesRow[] = $derived(
    normalizeRows({ data, x: x ?? "x", y: y ?? "y", z: z ?? "z" })
  );
  let unit_text = $derived(units ?? "");

  const card_group = getChartGroup();
  let sync_key = $derived(resolveChartSyncKey(syncKey, card_group));

  // Gaps go in with the readings: a frame made only of gaps keeps its slot on the strip and reads
  // "No data", as the pie's does.
  const ts = createTimeSeriesState({
    data: () => rows,
    annotations: () => annotations,
    syncKey: () => sync_key,
    timezone: () => timezone
  });

  $effect(() => {
    currentIso = ts.timestamp;
  });

  let resolved_orientation = $derived(resolveBreakdownOrientation({ order, orientation }));
  let membership = $derived(
    rankBreakdownMembers({ rows, order, maxSeries, otherLabel, otherSeries })
  );
  let frame_rows = $derived(fillBreakdownFrame({ frame: ts.display, membership, seriesLabels }));
  let is_scrubbed = $derived(ts.uniqueTimestamps.length > 1);
  let is_frame_empty = $derived(ts.display.every((row) => row.y === null));

  // Bars scale to the largest real group; columns, which never fold, to the range's extremes.
  let range_extent = $derived(
    measureBreakdownRange({ frames: ts.byTimestampMap.values(), membership })
  );

  // Bar lengths spring between frames the way the pie's slices do; their text keeps the true value.
  const drawn = createChartSpring(
    () => frame_rows.map((row) => row.value),
    () => motion,
    { reset: () => frame_rows.map((row) => row.key).join("\u0000") }
  );

  /**
   * By series, decided once per membership so a group keeps its color in every frame: pinned colors
   * first, then the cartesian rotation with the pinned ones taken out of it, as the container
   * assigns series colors. Unlike ChartRadial's rotation it leaves gray to `Other`. A pinned
   * entry's `label` is the group's key.
   */
  let member_colors = $derived.by(() => {
    const assigned: Map<string, Color> = new Map();

    if (colorMode === "single") return assigned;

    const taken: Set<Color> = new Set();

    for (const member of membership.members) {
      const pinned = colors.find((one) => one.label === member)?.color;

      if (!pinned) continue;

      assigned.set(member, getColor(pinned));
      taken.add(getColor(pinned));
    }

    let rotation = 0;

    for (const member of membership.members) {
      if (assigned.has(member)) continue;

      let next = seriesColor(rotation++);

      for (let step = 0; step < SERIES_COLORS.length && taken.has(next); step++) {
        next = seriesColor(rotation++);
      }

      assigned.set(member, next);
    }

    return assigned;
  });

  let shown_rows: BreakdownRow[] = $derived(
    frame_rows.map((row, position) => {
      let row_color: Color = member_colors.get(row.key) ?? color;

      if (row.isOther) row_color = "gray";

      return { ...row, drawn: drawn.current[position] ?? row.value, color: row_color };
    })
  );

  let is_frame_incomplete = $derived(
    isPointPending({
      at: ts.timestamp ? new Date(ts.timestamp) : undefined,
      incompleteFrom,
      pendingRanges
    })
  );
  let hovered = $state<string | null>(null);
  let readout = $derived(
    describeBreakdown({
      rows: frame_rows,
      hovered: showTooltip ? hovered : null,
      caption,
      units: unit_text,
      frameLabel: is_scrubbed ? ts.label : "",
      isSoFar: is_frame_incomplete,
      isEmpty: is_frame_empty,
      isOtherNamed: resolved_orientation === "vertical"
    })
  );

  // Columns: one series in one hue, or one series per group so each takes its own color. Stacked,
  // a per-group series fills its whole slot, since it holds a reading in that slot alone. They
  // carry the measured value, never the spring's: the container's tooltip reads the column's value
  // as the reading, so the columns change frame in one step.
  // A caller's Other has no slot among the categories, so the caption names it instead. Each
  // column's category is its group's key, so two groups sharing a label keep two columns.
  let column_rows = $derived(
    shown_rows
      .filter((row) => !row.isOther)
      .map((row) => ({ x: row.key, y: row.value, z: row.key }))
  );
  let column_labels = $derived(Object.fromEntries(shown_rows.map((row) => [row.key, row.label])));
  let column_colors = $derived.by(() => {
    const by_key: Record<string, string> = {};

    for (const row of shown_rows) {
      if (row.color) by_key[row.key] = row.color;
    }

    return by_key;
  });

  // A scrubbed chart holds its axis at the range's extremes, so the y labels stay put under
  // playback and a negative frame stays inside the plot.
  let column_axis: ChartAxisConfig = $derived.by(() => {
    if (!is_scrubbed) return {};

    const [lower, upper] = resolveBreakdownColumnDomain({
      min: range_extent.realMin,
      max: range_extent.realMax
    });

    return { mode: "fixed", min: lower, max: upper };
  });

  // A range whose only readings sit in Other has no real group to scale to.
  let bars_scale_max = $derived(range_extent.realMax > 0 ? range_extent.realMax : range_extent.max);
</script>

<div data-chart="breakdown" class="flex w-full min-w-0 flex-col gap-2">
  <div class="flex w-full min-w-0 items-start gap-2">
    <ChartLabel class="min-w-0 flex-1" {label} caption={readout} />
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

  {#if resolved_orientation === "vertical"}
    <div data-chart="breakdown-columns" class="w-full min-w-0" style:height="{height}px">
      <!--
        One hue: an empty series label, since the tooltip already names the column. By series: one
        series per group, and the container's tooltip would list every other group as n/a, so the
        caption carries the reading instead.
      -->
      <ChartCartesian
        data={column_rows}
        z={colorMode === "by_series" ? "z" : undefined}
        xScale="band"
        categoryLabels={column_labels}
        y={column_axis}
        units={unit_text}
        {motion}
        height="h-full"
        showTooltip={showTooltip && colorMode === "single"}
        oncategoryhover={(category) => (hovered = category)}
      >
        {#if colorMode === "by_series"}
          <ChartColumn y="y" stack color={column_colors} />
        {:else}
          <ChartColumn y="y" label="" {color} />
        {/if}
        <ChartAxisX ticks={Math.ceil(column_rows.length / Math.max(1, labelEvery))} />
        <ChartAxisY />
      </ChartCartesian>
    </div>
  {:else}
    <BreakdownBars
      data={shown_rows}
      scaleMax={bars_scale_max}
      units={unit_text}
      {color}
      {visibleRows}
      {barScale}
      {showTooltip}
      {motion}
      onrowhover={(row_key) => (hovered = row_key)}
    />
  {/if}

  {#if showBrush && is_scrubbed}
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
