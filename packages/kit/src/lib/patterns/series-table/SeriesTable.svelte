<script lang="ts">
  import {
    Button,
    ChartChange,
    ChartMeter,
    ChartSparkline,
    Pagination,
    SkeletonText,
    Table,
    TableBody,
    TableCell,
    TableHeader,
    TableHeaderCell,
    TableRow
  } from "../../index.js";
  import type {
    Pagination as PaginationDetails,
    PaginationPageChange
  } from "../../ui/pagination/types.d.ts";
  import TitleTooltip from "../../ui/tooltip/TitleTooltip.svelte";
  import { merge } from "../../utils/css.js";
  import type { Color } from "../../utils/types.d.ts";
  import {
    formatSeriesTableShare,
    formatSeriesTableValue,
    pinOtherRowsLast,
    resolveNextSeriesTableSort,
    resolveSeriesTableColumnUnit
  } from "./seriesTable.js";
  import type {
    SeriesTableColumn,
    SeriesTableRow,
    SeriesTableSort,
    SeriesTableSortKey
  } from "./types.d.ts";

  /**
   * One row per series, each reduced over the range. The caller owns paging and sorting (the server
   * sorts the whole set), so this renders rows, reports header clicks and, given a pagination value,
   * renders Kit Pagination below the rows.
   *
   * Which columns fit is decided by the table's own width, not the viewport, so one component serves
   * a full-width metric page and a half-width dashboard card: below 50rem the Trend column drops,
   * below 40rem Change drops too, and below 24rem the share bar leaves its percent behind.
   */
  type Props = {
    rows: SeriesTableRow[];
    units?: string;
    columns?: SeriesTableColumn[];
    headers?: Partial<Record<SeriesTableColumn, string>>;
    sort?: SeriesTableSort | null;
    onsort?: (sort: SeriesTableSort) => void;
    pagination?: PaginationDetails | null;
    onpage?: PaginationPageChange;
    /** The share that fills the bar: 100 reads as share of the total, the largest share as rank. */
    shareMax?: number;
    /** Sparkline color. A folded row's sparkline is always gray. */
    color?: Color;
    /** Which way Change reads green: "down" for errors, latency, cost. */
    goodDirection?: "up" | "down";
    /** "column" prints every value in the unit of the largest value on show; "row" lets each pick. */
    unitScope?: "column" | "row";
    /** A CSS length. Past it the rows scroll under a sticky header. */
    maxHeight?: string | null;
    isLoading?: boolean;
    skeletonRows?: number;
    emptyTitle?: string;
    emptyMessage?: string;
    class?: string;
  };

  let {
    rows,
    units = "",
    columns = ["label", "value", "share", "change", "sparkline"],
    headers = {},
    sort = null,
    onsort,
    pagination = null,
    onpage,
    shareMax = 100,
    color = "blue",
    goodDirection = "up",
    unitScope = "column",
    maxHeight = null,
    isLoading = false,
    skeletonRows = 8,
    emptyTitle = "No series in this range",
    emptyMessage = "The metric recorded no values in the selected range.",
    class: classes = ""
  }: Props = $props();

  const DEFAULT_HEADERS: Record<SeriesTableColumn, string> = {
    label: "Series",
    value: "Value",
    share: "Share",
    change: "Change",
    sparkline: "Trend"
  };

  // The container queries in the style block hide columns by these classes.
  const COLUMN_CLASSES: Record<SeriesTableColumn, string> = {
    label: "",
    value: "tabular-nums",
    share: "series-col-share",
    change: "series-col-change tabular-nums",
    sparkline: "series-col-sparkline"
  };

  const SKELETON_WIDTHS: Record<SeriesTableColumn, string> = {
    label: "w-32",
    value: "w-14",
    share: "w-28",
    change: "w-12",
    sparkline: "w-24"
  };

  let column_signature = $derived(columns.join(","));
  let ordered_rows = $derived(pinOtherRowsLast(rows));
  let column_unit = $derived(resolveSeriesTableColumnUnit({ rows, units, unitScope }));

  function headerText(column: SeriesTableColumn) {
    return headers[column] ?? DEFAULT_HEADERS[column];
  }

  function toggleSort(by: SeriesTableSortKey) {
    onsort?.(resolveNextSeriesTableSort({ sort, by }));
  }
</script>

{#snippet sortableHeader(column: SeriesTableSortKey)}
  {@const is_active = sort?.by === column}
  <div class={merge("flex min-w-0 items-center gap-2", column === "label" ? "" : "justify-end")}>
    <TitleTooltip text={headerText(column)} showWhenTruncated>
      {#snippet children(tooltip)}
        <span class="min-w-0 truncate" {@attach tooltip}>{headerText(column)}</span>
      {/snippet}
    </TitleTooltip>
    {#if onsort}
      <!-- Button renders an icon-only solid as outline, so ghost for the unsorted columns leaves
           the active one the only bordered. -->
      <Button
        size="small"
        theme={is_active ? "outline" : "ghost"}
        icon={is_active && sort ? sort.direction : "minus"}
        ariaLabel={is_active && sort?.direction === "desc"
          ? `Sort by ${headerText(column)} ascending`
          : `Sort by ${headerText(column)} descending`}
        onclick={() => toggleSort(column)}
      />
    {/if}
  </div>
{/snippet}

<!-- data-tg-card-table lays the table out like a direct Kit Table in a CardBody: full bleed, its
wrapper rounding the card corners it reaches as Table's own does one level up. -->
<div
  class={merge(
    "series-table w-full min-w-0 sm:[:is(.data-tg-card-wrapper,.data-tg-card-wrapper>.data-tg-table-padding-auto:first-child)>&:first-child>[data-tg-table-wrapper]:first-child]:rounded-t-lg sm:[:is(.data-tg-card-wrapper,.data-tg-card-wrapper>.data-tg-table-padding-auto:last-child)>&:last-child>[data-tg-table-wrapper]:last-child]:rounded-b-lg",
    classes
  )}
  data-tg-card-table
  data-scroll={maxHeight ? "" : undefined}
  style:--series-table-max-height={maxHeight}
>
  <!-- Column cells claim their registry index once on mount, so a changed column set remounts. -->
  {#key column_signature}
    <Table>
      <TableHeader>
        <TableRow>
          {#each columns as column (column)}
            {#if column === "label"}
              <!-- max-w-0, as the label body cells get from `truncate`: the column takes what the
                   numbers leave and its header truncates instead of pushing Share off the card. -->
              <TableHeaderCell width="fill" class="max-w-0"
                >{@render sortableHeader("label")}</TableHeaderCell
              >
            {:else if column === "sparkline"}
              <TableHeaderCell align="right" width="content" class={COLUMN_CLASSES.sparkline}>
                <span class="whitespace-nowrap">{headerText("sparkline")}</span>
              </TableHeaderCell>
            {:else}
              <TableHeaderCell align="right" width="content" class={COLUMN_CLASSES[column]}>
                {@render sortableHeader(column)}
              </TableHeaderCell>
            {/if}
          {/each}
        </TableRow>
      </TableHeader>

      <TableBody>
        {#if isLoading}
          {#each Array(skeletonRows) as _, row_index (row_index)}
            <TableRow class="hover:bg-transparent">
              {#each columns as column (column)}
                <TableCell class={merge("py-2", COLUMN_CLASSES[column])}>
                  <div
                    class={merge("flex h-6 items-center", column === "label" ? "" : "justify-end")}
                  >
                    <SkeletonText class={SKELETON_WIDTHS[column]} />
                  </div>
                </TableCell>
              {/each}
            </TableRow>
          {/each}
        {:else if ordered_rows.length === 0}
          <TableRow class="hover:bg-transparent">
            <TableCell colspan={columns.length}>
              <div class="flex flex-col items-center gap-1 px-4 py-10 text-center">
                <p class="text-sm font-semibold text-gray-1000">{emptyTitle}</p>
                <p class="max-w-sm text-xs text-balance text-gray-800">{emptyMessage}</p>
              </div>
            </TableCell>
          </TableRow>
        {:else}
          {#each ordered_rows as row (row.label)}
            <TableRow class={row.isOther ? "bg-background-200" : ""}>
              {#each columns as column (column)}
                {#if column === "label"}
                  <!-- A 24px line, the sparkline's height, so a row is as tall with Trend hidden as
                       shown, and as tall as a skeleton row. -->
                  <TableCell truncate class="py-2">
                    <TitleTooltip text={row.label} showWhenTruncated>
                      {#snippet children(tooltip)}
                        <span
                          class={merge(
                            "block truncate leading-6",
                            row.isOther ? "text-gray-900" : ""
                          )}
                          {@attach tooltip}
                        >
                          {#each row.label.split(" | ") as part, part_index (part_index)}
                            {#if part_index > 0}<span class="px-1 text-gray-600">|</span>{/if}{part}
                          {/each}
                        </span>
                      {/snippet}
                    </TitleTooltip>
                  </TableCell>
                {:else if column === "value"}
                  <TableCell class={merge("py-2", COLUMN_CLASSES.value)}>
                    {formatSeriesTableValue({ value: row.value, units, columnUnit: column_unit })}
                  </TableCell>
                {:else if column === "share"}
                  <TableCell class={merge("py-2", COLUMN_CLASSES.share)}>
                    <div class="flex items-center justify-end gap-3">
                      <ChartMeter
                        class="series-share-bar w-20"
                        value={row.share}
                        max={shareMax}
                        tone={row.isOther ? "muted" : "neutral"}
                      />
                      <span class="w-12 text-right tabular-nums"
                        >{formatSeriesTableShare(row.share)}</span
                      >
                    </div>
                  </TableCell>
                {:else if column === "change"}
                  <TableCell class={merge("py-2", COLUMN_CLASSES.change)}>
                    <ChartChange value={row.change} {goodDirection} />
                  </TableCell>
                {:else}
                  <TableCell class={merge("py-2", COLUMN_CLASSES.sparkline)}>
                    <ChartSparkline
                      class="ml-auto w-24"
                      data={row.sparkline}
                      color={row.isOther ? "gray" : color}
                      showLastDot
                    />
                  </TableCell>
                {/if}
              {/each}
            </TableRow>
          {/each}
        {/if}
      </TableBody>
    </Table>
  {/key}

  {#if pagination}
    <div class="border-t-[0.5px] border-gray-400 px-4 py-3">
      <Pagination {pagination} {onpage} />
    </div>
  {/if}
</div>

<style>
  .series-table {
    container: tg-series-table / inline-size;
  }

  /* The cell padding that a hidden last column carried moves to the new last visible column. */
  @container tg-series-table (width < 50rem) {
    .series-table :global(.series-col-sparkline) {
      display: none;
    }
    .series-table :global(.series-col-change) {
      padding-right: 1rem;
    }
  }

  @container tg-series-table (width < 40rem) {
    .series-table :global(.series-col-change) {
      display: none;
    }
    .series-table :global(.series-col-share) {
      padding-right: 1rem;
    }
  }

  @container tg-series-table (width < 24rem) {
    .series-table :global(.series-share-bar) {
      display: none;
    }
  }

  /* Table's own wrapper is the scroll container (it is already overflow-x), so the header sticks
     inside it. The thead's border belongs to the collapsed table and scrolls away, so the sticky
     header draws its own rule. */
  .series-table[data-scroll] :global([data-tg-table-wrapper]) {
    max-height: var(--series-table-max-height);
    overflow-y: auto;
  }
  .series-table[data-scroll] :global(thead) {
    position: sticky;
    top: 0;
    z-index: 1;
    box-shadow: inset 0 -0.5px 0 var(--color-gray-400);
  }
</style>
