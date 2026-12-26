<script lang="ts">
  import { getColor } from "#lib/utils/colors.js";
  import type { Color } from "#lib/utils/types.d.ts";
  import { onDestroy } from "svelte";
  import { clipAnnotationToDomain } from "./annotations.js";
  import {
    buildCellGrid,
    formatCellGridLabel,
    isCellGridCellPending,
    isFieldDimension,
    listCellGridBoundaries,
    resolveCellGridCellSeries,
    resolveCellGridIntensity
  } from "./cellGrid.js";
  import type {
    CellGridAxisLabel,
    CellGridCell,
    CellGridDimension,
    CellGridPanel,
    CellGridPanelDimension,
    CellGridRow
  } from "./cellGrid.js";
  import { createCellTooltip } from "./cellTooltip.svelte.js";
  import { normalizeRows } from "./channels.js";
  import type { ChartAnnotationItem, ChartChannel } from "./chart.js";
  import ChartLabel from "./Label.svelte";
  import { createBucketClock } from "./progress.svelte.js";
  import SoFarPattern from "./SoFarPattern.svelte";
  import UncoveredPattern from "./UncoveredPattern.svelte";
  import { addUnits } from "./units.js";

  type Props = {
    /** Timestamped rows, `{ x, y, z }` or any shape the x, y and z channels read. */
    data?: CellGridRow[] | any[];
    x?: ChartChannel;
    y?: ChartChannel;
    z?: ChartChannel;
    /** What places a cell in its row: a time dimension, a field with its keys, or null for one row. */
    rows: CellGridDimension;
    /** What places a cell in its column. */
    columns: CellGridDimension;
    /** "month" draws one grid per calendar month, the way a printed calendar does. */
    panels?: CellGridPanelDimension;
    /** Which `z` to draw; defaults to the first series. Ignored when a dimension reads `z`. */
    series?: string;
    colors?: { label: string; color: Color | string }[];
    /** Base palette color: intensity is its 700 shade at 10% to 100% opacity. */
    color?: Color;
    /** The wall clock every cell is placed on: the viewer's zone or UTC. */
    timezone?: "local" | "utc";
    weekStart?: 0 | 1;
    /** How the values that land in one cell combine: counts sum, averages take the mean. */
    reduce?: "sum" | "mean";
    units?: string;
    label?: string;
    caption?: string;
    /** Tooltip and legend text for a cell no value reached. */
    emptyLabel?: string;
    showTooltip?: boolean;
    showLegend?: boolean;
    /** The peak readout at the end of the legend, when the grid has no panels and room for it. */
    showPeak?: boolean;
    /** Columns share the container width; rows follow up to a readable height. */
    fit?: boolean;
    /** Fitted cells grow square up to this height, then only widen; null keeps them square. */
    maxCellHeight?: number | null;
    cellSize?: number;
    /** Cell width when it differs from its height (a week view's wide hour cells). */
    cellWidth?: number;
    /** Spacing between cells. Omitted, 2px, thinning to 1px when fitted cells get small. */
    cellGap?: number;
    /** Controlled clock for the So far state of dated cells. */
    currentTime?: Date;
    /** Dated cells ending after this instant show as So far. */
    incompleteFrom?: Date;
    pendingRanges?: { start: Date; end: Date }[];
    annotations?: ChartAnnotationItem<Date>[];
    onannotationselect?: (annotations: ChartAnnotationItem<Date>[]) => void;
    /** `start`/`end` are the clicked period in a dated grid and null in a cyclic one. */
    oncellclick?: (cell: CellGridCell & { series: string }) => void;
    class?: string;
  };

  let {
    data = [],
    x,
    y,
    z,
    rows,
    columns,
    panels = null,
    series,
    colors = [],
    color = "blue",
    timezone = "local",
    weekStart = 0,
    reduce = "sum",
    units = "",
    label = "",
    caption = "",
    emptyLabel = "No data",
    showTooltip = true,
    showLegend = true,
    showPeak = true,
    fit = false,
    maxCellHeight = 24,
    cellSize = 14,
    cellWidth,
    cellGap,
    currentTime,
    incompleteFrom,
    pendingRanges,
    annotations = [],
    onannotationselect,
    oncellclick,
    class: classes = ""
  }: Props = $props();

  const MIN_CELL_SIZE = 6;
  const DEFAULT_CELL_GAP = 2;
  // Fitted cells narrower than this pitch get a 1px gap, so a heatmap tile keeps room for its cells.
  const THIN_GAP_BELOW_PITCH = 14;
  const LABEL_GAP = 6;
  const PANEL_TITLE_HEIGHT = 16;
  const VALUE_ROW_HEIGHT = 16;
  const MIN_VALUE_ROW_PITCH = 28;
  const MIN_ROW_LABEL_SPACING = 18;
  const MIN_HOUR_COLUMN_SPACING = 36;
  const MIN_HOUR_ROW_SPACING = 72;
  const MIN_WEEK_LABEL_SPACING = 24;
  const MIN_SPELLED_WEEKDAY_PITCH = 28;
  const MIN_TWO_LINE_DAY_PITCH = 40;
  // Below this width the peak readout competes with the legend for one line, so it goes.
  const PEAK_READOUT_MIN_WIDTH = 480;
  const LEGEND_OPACITIES = [0.1, 0.3, 0.5, 0.7, 1.0];
  // A zero cell and a padded calendar day share one quiet gray.
  const GRAY_CELL_STYLE = "fill: var(--color-gray-200); opacity: 0.5;";

  const component_id = $props.id();
  // Like Uptime, a top-row tooltip may rise above the chart instead of flipping over the cells.
  const tooltip = createCellTooltip(8, 48);
  let container = $state<HTMLDivElement>();
  let container_width = $state(0);
  // The hovered cell is a key, so its tooltip reads the current pending state as the clock moves.
  let hover_key: string | null = $state(null);
  let anchor_x = $state(0);
  let anchor_y = $state(0);
  let anchor_bottom = $state(0);
  let hover_clear_timer: ReturnType<typeof setTimeout> | undefined;

  onDestroy(() => clearTimeout(hover_clear_timer));

  let normalized: CellGridRow[] = $derived(normalizeRows({ data, x, y, z }));
  let reads_series_field = $derived(
    [rows, columns].some((dimension) => isFieldDimension(dimension) && dimension.field === "z")
  );
  let resolved_series = $derived(
    series || [...new Set(normalized.map((row) => String(row.z ?? "")))][0] || ""
  );
  let series_rows = $derived(
    reads_series_field
      ? normalized
      : normalized.filter((row) => String(row.z ?? "") === resolved_series)
  );
  let resolved_color = $derived.by(() => {
    const match = colors.find((entry) => entry.label === resolved_series);

    return getColor(match ? match.color : color, 0);
  });
  let intensity_fill = $derived(`var(--color-${resolved_color}-700)`);

  let grid = $derived(
    buildCellGrid({ data: series_rows, rows, columns, panels, timezone, weekStart, reduce })
  );

  // The clock wakes at the cells' own starts and ends: a local day, a month or an offset hour ends
  // at its own instant, which no UTC bucket boundary matches.
  let pending_boundaries = $derived(listCellGridBoundaries(grid));
  const clock = createBucketClock(() => ({
    interval: null,
    currentTime,
    boundaries: pending_boundaries
  }));

  // Annotations clip to the cells in range, so an ongoing one stops at the last period with data
  // instead of running across the padded rest of a month.
  let annotation_domain = $derived.by(() => {
    if (!annotations.length || !grid.isDated) return null;

    let start = Infinity;
    let end = -Infinity;

    for (const cell of grid.cells) {
      if (!cell.start || !cell.end || cell.isOutsideRange) continue;

      start = Math.min(start, cell.start.getTime());
      end = Math.max(end, cell.end.getTime() - 1);
    }

    return Number.isFinite(start) ? { start, end } : null;
  });

  function listCellAnnotations(cell: CellGridCell) {
    if (!annotation_domain || !cell.start || !cell.end || cell.isOutsideRange) return [];

    const cell_start = cell.start.getTime();
    const cell_end = cell.end.getTime();
    const domain = annotation_domain;

    return annotations.filter((annotation) => {
      const clipped = clipAnnotationToDomain(annotation, domain.start, domain.end);

      if (!clipped) return false;
      if (clipped.isPoint) return clipped.start >= cell_start && clipped.start < cell_end;

      return clipped.start < cell_end && clipped.end >= cell_start;
    });
  }

  // ── Geometry ──
  let row_label_width = $derived.by(() => {
    if (rows === "weekday" || rows === "hour" || rows === "month") return 32;
    if (rows === "day") return 52;

    const longest = Math.max(
      0,
      ...grid.panels.flatMap((panel) => panel.rowLabels.map((entry) => entry.text.length))
    );

    return longest > 0 ? Math.ceil(longest * 5.5) + LABEL_GAP + 4 : 0;
  });
  let column_header_height = $derived.by(() => {
    if (columns === null) return 0;
    if (columns === "day") return 28;
    if (columns === "hour" || isFieldDimension(columns)) return 18;

    return 16;
  });
  let title_height = $derived(panels ? PANEL_TITLE_HEIGHT : 0);
  let is_fitted = $derived(fit && !panels);
  let fit_pitch = $derived(
    Math.floor(
      Math.max(0, container_width - row_label_width) / Math.max(1, grid.panels[0]?.columnCount ?? 1)
    )
  );
  let gap = $derived.by(() => {
    if (cellGap !== undefined) return cellGap;
    if (is_fitted && fit_pitch < THIN_GAP_BELOW_PITCH) return 1;

    return DEFAULT_CELL_GAP;
  });
  let cell_width = $derived(
    is_fitted ? Math.max(MIN_CELL_SIZE, fit_pitch - gap) : (cellWidth ?? cellSize)
  );
  let cell_height = $derived.by(() => {
    if (!is_fitted) return cellSize;
    if (maxCellHeight === null) return cell_width;

    return Math.min(cell_width, maxCellHeight);
  });
  let pitch_x = $derived(cell_width + gap);
  let pitch_y = $derived(cell_height + gap);
  let is_ready = $derived(!is_fitted || container_width > 0);
  let is_peak_visible = $derived(showPeak && !panels && container_width >= PEAK_READOUT_MIN_WIDTH);

  type PlacedCell = {
    cell: CellGridCell;
    x: number;
    y: number;
    opacity: number | null;
    is_pending: boolean;
    annotations: ChartAnnotationItem<Date>[];
  };

  type PlacedLabel = CellGridAxisLabel & {
    x: number;
    y: number;
    anchor: "start" | "middle" | "end";
  };

  type PlacedPanel = {
    panel: CellGridPanel;
    width: number;
    height: number;
    header_height: number;
    has_value_row: boolean;
    cells: PlacedCell[];
    row_labels: PlacedLabel[];
    column_labels: PlacedLabel[];
  };

  /**
   * Thins an axis to labels that sit apart: hour ticks every 3, 6 or 12 hours, weekdays every other
   * row when rows are short (Mon, Wed, Fri), month names only where the previous one has room.
   */
  function selectAxisLabels(
    dimension: CellGridDimension,
    axis: "row" | "column",
    labels: CellGridAxisLabel[],
    pitch: number
  ) {
    if (dimension === "week") {
      const kept: CellGridAxisLabel[] = [];

      for (const entry of labels) {
        const previous = kept[kept.length - 1];

        if (!previous || (entry.index - previous.index) * pitch >= MIN_WEEK_LABEL_SPACING) {
          kept.push(entry);
        }
      }

      return kept;
    }

    let spacing = MIN_ROW_LABEL_SPACING;
    let steps = [1, 2, 3, 4, 6, 12];
    let offset_when_thinned = 0;

    if (dimension === "hour") {
      spacing = axis === "row" ? MIN_HOUR_ROW_SPACING : MIN_HOUR_COLUMN_SPACING;
      steps = [3, 6, 12];
    } else if (dimension === "weekday" && axis === "row") {
      offset_when_thinned = 1;

      // Weekday rows beside a year of weeks keep the contribution calendar's every other row at any
      // cell size.
      if (columns === "week") steps = [2];
    } else if (dimension === "day" && axis === "column") {
      spacing = pitch >= MIN_TWO_LINE_DAY_PITCH ? 0 : 32;
      steps = [1, 2, 7, 14];
    } else if (axis === "column") {
      spacing = 0;
    }

    const step = steps.find((candidate) => candidate * pitch >= spacing) ?? steps[steps.length - 1];
    const offset = step === 1 ? 0 : offset_when_thinned;

    return labels.filter((entry) => entry.index % step === offset % step);
  }

  function formatColumnLabel(dimension: CellGridDimension, entry: CellGridAxisLabel) {
    if (dimension === "weekday" && pitch_x < MIN_SPELLED_WEEKDAY_PITCH) return entry.text.charAt(0);
    if (dimension === "day" && pitch_x < MIN_TWO_LINE_DAY_PITCH) return entry.detail;

    return entry.text;
  }

  let placed_panels: PlacedPanel[] = $derived.by(() => {
    const cells_by_panel = new Map<number, CellGridCell[]>();

    for (const cell of grid.cells) {
      const list = cells_by_panel.get(cell.panel);

      if (list) list.push(cell);
      else cells_by_panel.set(cell.panel, [cell]);
    }

    return grid.panels.map((panel) => {
      const header_height = title_height + column_header_height;
      const has_value_row = panel.rowCount === 1 && pitch_x >= MIN_VALUE_ROW_PITCH;
      const cells = (cells_by_panel.get(panel.index) ?? []).map((cell) => ({
        cell,
        x: row_label_width + cell.column * pitch_x,
        y: header_height + cell.row * pitch_y,
        opacity: resolveCellGridIntensity(cell.value, grid.maxValue),
        is_pending: isCellGridCellPending({
          cell,
          currentTime: clock.current,
          incompleteFrom,
          pendingRanges
        }),
        annotations: listCellAnnotations(cell)
      }));

      const row_labels = selectAxisLabels(rows, "row", panel.rowLabels, pitch_y).map((entry) => {
        let text = entry.text;

        if (rows === "day") text = `${entry.text} ${entry.detail}`;

        return {
          ...entry,
          text,
          x: row_label_width - LABEL_GAP,
          y: header_height + entry.index * pitch_y + cell_height / 2,
          anchor: "end" as const
        };
      });

      const column_labels = selectAxisLabels(columns, "column", panel.columnLabels, pitch_x).map(
        (entry) => ({
          ...entry,
          text: formatColumnLabel(columns, entry),
          detail: columns === "day" && pitch_x >= MIN_TWO_LINE_DAY_PITCH ? entry.detail : "",
          x:
            columns === "week"
              ? row_label_width + entry.index * pitch_x
              : row_label_width + entry.index * pitch_x + cell_width / 2,
          y: title_height + 10,
          anchor: columns === "week" ? ("start" as const) : ("middle" as const)
        })
      );

      return {
        panel,
        width: row_label_width + panel.columnCount * pitch_x,
        height: header_height + panel.rowCount * pitch_y + (has_value_row ? VALUE_ROW_HEIGHT : 0),
        header_height,
        has_value_row,
        cells,
        row_labels,
        column_labels
      };
    });
  });

  // The legend names only the states drawn: a pending gap shows So far, not the no-data hatch.
  let drawn_cell_states = $derived(
    new Set(
      placed_panels.flatMap((placed) =>
        placed.cells.filter((entry) => !entry.cell.isOutsideRange).map(resolveCellState)
      )
    )
  );
  let placed_cell_by_key = $derived(
    new Map(
      placed_panels.flatMap((placed) =>
        placed.cells.map((entry): [string, PlacedCell] => [entry.cell.key, entry])
      )
    )
  );
  let hover = $derived(hover_key === null ? null : (placed_cell_by_key.get(hover_key) ?? null));
  let tooltip_series = $derived(reads_series_field ? "" : resolved_series);

  function formatValue(value: number | null) {
    if (value === null) return emptyLabel;

    return addUnits(value, units, { exact: true })?.formatted ?? String(value);
  }

  function resolveCellState(entry: PlacedCell) {
    if (entry.is_pending) return "pending";
    if (entry.opacity === null) return "empty";
    if (entry.opacity === 0) return "zero";

    return "value";
  }

  function cellStyle(entry: PlacedCell, panel_index: number) {
    if (entry.is_pending) return `fill: url(#${component_id}-pending-${panel_index}); opacity: 1;`;
    if (entry.opacity === null) return `fill: url(#${component_id}-empty-${panel_index});`;
    if (entry.opacity === 0) return GRAY_CELL_STYLE;

    return `fill: ${intensity_fill}; opacity: ${entry.opacity};`;
  }

  function isLabelActive(panel_index: number, axis: "row" | "column", index: number) {
    if (!hover || hover.cell.panel !== panel_index) return false;

    return axis === "row" ? hover.cell.row === index : hover.cell.column === index;
  }

  // Day columns name their days in the darker 11px weight; weekday columns letter their days in the
  // lighter gray of a printed calendar.
  function resolveColumnLabelClass(panel_index: number, index: number) {
    if (isLabelActive(panel_index, "column", index))
      return "fill-gray-1000 text-[10px] font-medium";
    if (columns === "day") return "fill-gray-800 text-[11px] font-medium";
    if (columns === "weekday") return "fill-gray-500 text-[10px]";

    return "fill-gray-600 text-[10px]";
  }

  function handleCellHover(event: MouseEvent, entry: PlacedCell) {
    if (!showTooltip || !container) return;

    clearTimeout(hover_clear_timer);

    const container_rect = container.getBoundingClientRect();
    const cell_rect = (event.currentTarget as Element).getBoundingClientRect();

    anchor_x = cell_rect.left + cell_rect.width / 2 - container_rect.left;
    anchor_y = cell_rect.top - container_rect.top;
    anchor_bottom = cell_rect.bottom - container_rect.top;
    hover_key = entry.cell.key;
    tooltip.update(anchor_x, container_width);
  }

  function handleCellLeave() {
    clearTimeout(hover_clear_timer);
    hover_key = null;
  }

  // The tooltip glides across the gaps between cells, but parking on labels, padding or empty space
  // clears it shortly after.
  function scheduleHoverClear(event: MouseEvent) {
    if (!hover) return;
    if (event.target instanceof SVGRectElement) return;

    clearTimeout(hover_clear_timer);
    hover_clear_timer = setTimeout(() => (hover_key = null), 120);
  }

  function handleCellClick(entry: PlacedCell) {
    if (entry.annotations.length) onannotationselect?.(entry.annotations);

    const series = resolveCellGridCellSeries({
      cell: entry.cell,
      rows,
      columns,
      selectedSeries: resolved_series
    });

    oncellclick?.({ ...entry.cell, series });
  }
</script>

{#snippet panelGrid(placed: PlacedPanel)}
  {@const panel_index = placed.panel.index}
  <svg width={placed.width} height={placed.height} class="block">
    <defs>
      <SoFarPattern id={`${component_id}-pending-${panel_index}`} background />
      <UncoveredPattern id={`${component_id}-empty-${panel_index}`} background />
    </defs>

    {#if placed.panel.title}
      <text class="fill-gray-800 text-[11px] font-medium" x={0} y={12}>{placed.panel.title}</text>
    {/if}

    {#each placed.column_labels as entry (entry.index)}
      <text
        class={resolveColumnLabelClass(panel_index, entry.index)}
        text-anchor={entry.anchor}
        x={entry.x}
        y={entry.y}>{entry.text}</text
      >
      {#if entry.detail}
        <text class="fill-gray-500 text-[10px]" text-anchor="middle" x={entry.x} y={entry.y + 12}
          >{entry.detail}</text
        >
      {/if}
    {/each}

    {#each placed.row_labels as entry (entry.index)}
      <text
        class={isLabelActive(panel_index, "row", entry.index)
          ? "fill-gray-1000 text-[10px] font-medium"
          : "fill-gray-600 text-[10px]"}
        text-anchor={entry.anchor}
        dominant-baseline="central"
        x={entry.x}
        y={entry.y}>{entry.text}</text
      >
    {/each}

    {#each placed.cells as entry (entry.cell.key)}
      {#if entry.cell.isOutsideRange}
        <!-- Padding completes the calendar frame; it was never requested, so it takes no hover,
             click or annotation. -->
        <rect
          aria-hidden="true"
          data-cell-state="outside"
          data-date={entry.cell.start?.toISOString()}
          class="pointer-events-none"
          x={entry.x}
          y={entry.y}
          width={cell_width}
          height={cell_height}
          rx="2"
          style={GRAY_CELL_STYLE}
        />
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <rect
          role="img"
          aria-label={`${formatCellGridLabel(entry.cell, grid)} · ${formatValue(entry.cell.value)}`}
          data-cell-state={resolveCellState(entry)}
          data-date={entry.cell.start?.toISOString()}
          data-pending={entry.is_pending || undefined}
          class={oncellclick || onannotationselect ? "cursor-pointer" : ""}
          x={entry.x}
          y={entry.y}
          width={cell_width}
          height={cell_height}
          rx="2"
          style={cellStyle(entry, panel_index)}
          onmouseenter={(event) => handleCellHover(event, entry)}
          onclick={() => handleCellClick(entry)}
        />
        {#if entry.annotations.length}
          <rect
            x={entry.x}
            y={entry.y}
            width={cell_width}
            height={cell_height}
            rx="2"
            class="pointer-events-none fill-none stroke-red-500 stroke-2"
            class:animate-pulse={entry.annotations.some((annotation) => annotation.end == null)}
          />
        {/if}
        {#if hover_key === entry.cell.key}
          <rect
            class="pointer-events-none fill-none stroke-gray-1000"
            x={entry.x - 0.5}
            y={entry.y - 0.5}
            width={cell_width + 1}
            height={cell_height + 1}
            rx="2.5"
            stroke-width="1"
          />
        {/if}
        {#if placed.has_value_row && entry.cell.value !== null}
          <text
            class="fill-gray-700 text-[10px]"
            text-anchor="middle"
            x={entry.x + cell_width / 2}
            y={entry.y + pitch_y + 10}>{formatValue(entry.cell.value)}</text
          >
        {/if}
      {/if}
    {/each}
  </svg>
{/snippet}

<div
  class="relative w-full min-w-0 select-none {classes}"
  data-chart="cell-grid"
  bind:this={container}
  bind:clientWidth={container_width}
>
  {#if label || caption}<ChartLabel class="mb-3" {label} {caption} />{/if}

  {#if is_ready}
    {#if panels}
      <!-- Panels center like a radial or a gauge in the same space; `safe` keeps a panel wider
           than a narrow container scrollable from its first column instead of clipped on the left. -->
      <div
        class="flex flex-wrap [justify-content:safe_center] gap-6 overflow-x-auto"
        role="presentation"
        onmousemove={scheduleHoverClear}
        onmouseleave={handleCellLeave}
      >
        {#each placed_panels as placed (placed.panel.key)}
          <div class="shrink-0">{@render panelGrid(placed)}</div>
        {/each}
      </div>
    {:else}
      <div
        class="overflow-x-auto"
        role="presentation"
        onmousemove={scheduleHoverClear}
        onmouseleave={handleCellLeave}
      >
        {#each placed_panels as placed (placed.panel.key)}
          {@render panelGrid(placed)}
        {/each}
      </div>
    {/if}
  {/if}

  {#if hover && showTooltip}
    <div
      bind:this={tooltip.ref}
      class="pointer-events-none absolute z-50 rounded-sm bg-background-100 p-2 text-sm whitespace-nowrap text-gray-1000 shadow-lg"
      style={tooltip.style(anchor_x, anchor_y, anchor_bottom)}
    >
      <p class="text-xs font-medium">{formatCellGridLabel(hover.cell, grid)}</p>
      {#if hover.is_pending}
        <p class="mt-1 text-xs text-gray-700">So far · awaiting observations</p>
      {/if}
      <div class="mt-1 flex items-center gap-1.5">
        {#if hover.opacity === null}
          <div class="empty-key h-2.5 w-2.5 rounded-xs"></div>
        {:else if hover.opacity === 0}
          <div class="h-2.5 w-2.5 rounded-xs bg-gray-200"></div>
        {:else}
          <div class="h-2.5 w-2.5 rounded-xs" style="background: {intensity_fill};"></div>
        {/if}
        {#if tooltip_series}<span class="text-xs text-gray-700">{tooltip_series}</span>{/if}
        <code class="text-xs font-semibold">{formatValue(hover.cell.value)}</code>
      </div>
    </div>
  {/if}

  {#if showLegend}
    <div
      class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-gray-600 {panels
        ? 'justify-center'
        : ''}"
    >
      <div class="flex items-center gap-1.5">
        <span>Less</span>
        {#each LEGEND_OPACITIES as opacity (opacity)}
          <div
            class="h-2.5 w-2.5 rounded-xs"
            style="background: {intensity_fill}; opacity: {opacity};"
          ></div>
        {/each}
        <span>More</span>
      </div>
      {#if drawn_cell_states.has("zero")}
        <div class="flex items-center gap-1.5">
          <div class="h-2.5 w-2.5 rounded-xs bg-gray-200 opacity-50"></div>
          <span>Zero</span>
        </div>
      {/if}
      {#if drawn_cell_states.has("empty")}
        <div class="flex items-center gap-1.5">
          <div class="empty-key h-2.5 w-2.5 rounded-xs"></div>
          <span>{emptyLabel}</span>
        </div>
      {/if}
      {#if drawn_cell_states.has("pending")}
        <div class="flex items-center gap-1.5">
          <div class="pending-key h-2.5 w-2.5 rounded-xs"></div>
          <span>So far</span>
        </div>
      {/if}
      {#if is_peak_visible && grid.peak}
        <span class="ml-auto">
          Peak
          <span class="font-medium text-gray-1000"
            >{formatCellGridLabel(grid.peak, grid)} · {formatValue(grid.peak.value)}</span
          >
        </span>
      {/if}
    </div>
  {/if}
</div>

<style>
  /* HTML twins of UncoveredPattern (terminal) and SoFarPattern (filling) for the legend and
     tooltip keys. A CSS gradient angle turns the other way from an SVG patternTransform, so the
     uncovered key's 45deg draws the same falling stripe as the pattern's rotate(-45). */
  .empty-key {
    background: repeating-linear-gradient(
      45deg,
      var(--color-gray-600) 0 1.2px,
      var(--color-gray-100) 1.2px 3.5px
    );
  }

  .pending-key {
    background: repeating-linear-gradient(
      -45deg,
      var(--color-gray-600) 0 1px,
      var(--color-gray-200) 1px 5px
    );
  }
</style>
