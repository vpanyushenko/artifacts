<script lang="ts">
  import type { CellGridCell, CellGridDimension, CellGridPanelDimension } from "./cellGrid.js";
  import ChartCellGrid from "./CellGrid.svelte";
  import type { CalendarChartProps } from "./chart.js";

  let {
    data = [],
    x,
    y,
    z,
    colors = [],
    color = "blue",
    view = "year",
    units = "",
    label = "",
    caption = "",
    showTooltip = true,
    timezone = "local",
    weekStart = 0,
    currentTime,
    incompleteFrom,
    pendingRanges,
    series,
    oncellclick,
    class: classes = "",
    cellSize = 14,
    cellGap = 2,
    fit = false,
    annotations = [],
    onannotationselect
  }: CalendarChartProps = $props();

  // Each view is a cell grid layout; every other prop passes through.
  const CALENDAR_VIEW_LAYOUTS: Record<
    "year" | "month" | "week",
    { rows: CellGridDimension; columns: CellGridDimension; panels: CellGridPanelDimension }
  > = {
    year: { rows: "weekday", columns: "week", panels: null },
    month: { rows: "week", columns: "weekday", panels: "month" },
    week: { rows: "hour", columns: "day", panels: null }
  };
  const WEEK_CELL_WIDTH = 64;

  let layout = $derived(CALENDAR_VIEW_LAYOUTS[view]);
  // Day buckets are UTC calendar dates, so the year and month views place them on the UTC clock in
  // both timezone modes; only the week view's hours follow the viewer's zone.
  let placement_timezone: "local" | "utc" = $derived(view === "week" ? timezone : "utc");

  function handleCellClick(cell: CellGridCell & { series: string }) {
    if (cell.start) oncellclick?.(cell.start, cell.value, cell.series, cell.end ?? undefined);
  }
</script>

<ChartCellGrid
  {data}
  {x}
  {y}
  {z}
  rows={layout.rows}
  columns={layout.columns}
  panels={layout.panels}
  {series}
  {colors}
  {color}
  {units}
  {label}
  {caption}
  {showTooltip}
  showPeak={false}
  timezone={placement_timezone}
  {weekStart}
  {currentTime}
  {incompleteFrom}
  {pendingRanges}
  fit={fit && view === "year"}
  maxCellHeight={null}
  {cellSize}
  cellWidth={view === "week" ? WEEK_CELL_WIDTH : undefined}
  {cellGap}
  {annotations}
  {onannotationselect}
  oncellclick={oncellclick ? handleCellClick : undefined}
  class={classes}
/>
