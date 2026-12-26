export type SeriesTableColumn = "label" | "value" | "share" | "change" | "sparkline";

export type SeriesTableSortKey = "label" | "value" | "share" | "change";

export type SeriesTableSort = { by: SeriesTableSortKey; direction: "asc" | "desc" };

/** One series reduced over the range: what one row of the table shows. */
export interface SeriesTableRow {
  /** Group value; multi-field groups arrive joined with " | ". */
  label: string;
  /** The series reduced over the range with the metric's aggregation. */
  value: number;
  /** Percent of the range total across EVERY series (0 to 100), not just the rows on show. */
  share: number;
  /** Percent change against the previous equal range; null when the series is new in this range. */
  change: number | null;
  /** The series' buckets over the range, oldest first. */
  sparkline: number[];
  /** The folded tail, drawn gray and pinned last whatever the sort. */
  isOther?: boolean;
}
