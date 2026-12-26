import { addUnits, resolveColumnUnit } from "../../ui/chart/units.js";

/** @typedef {import("./types.d.ts").SeriesTableRow} SeriesTableRow */
/** @typedef {import("./types.d.ts").SeriesTableSort} SeriesTableSort */
/** @typedef {import("./types.d.ts").SeriesTableSortKey} SeriesTableSortKey */
/** @typedef {import("../../ui/chart/units.js").ColumnUnit} ColumnUnit */

/**
 * The rows in the order given, with every folded Other row moved to the end. SeriesTable renders
 * this, so Other stays last whatever order the rows arrive in.
 *
 * @template {SeriesTableRow} T
 * @param {T[]} rows
 * @returns {T[]}
 */
export function pinOtherRowsLast(rows) {
  const series_rows = rows.filter((row) => row.isOther !== true);

  if (series_rows.length === rows.length) return rows;

  return [...series_rows, ...rows.filter((row) => row.isOther === true)];
}

/**
 * The rows in a sort, for a caller that holds the whole set rather than paging it from a server. A
 * series new in this range has no change, so it sorts after every measured change in both
 * directions. Ties break by label, and Other stays last.
 *
 * @template {SeriesTableRow} T
 * @param {{ rows: T[]; sort: SeriesTableSort }} options
 * @returns {T[]}
 */
export function sortSeriesTableRows({ rows, sort }) {
  const direction = sort.direction === "asc" ? 1 : -1;
  const sorted = [...rows].sort((a, b) => {
    if (sort.by === "label") return direction * a.label.localeCompare(b.label);
    if (sort.by === "change") {
      if (a.change === null && b.change === null) return a.label.localeCompare(b.label);
      if (a.change === null) return 1;
      if (b.change === null) return -1;

      return direction * (a.change - b.change) || a.label.localeCompare(b.label);
    }

    return direction * (a[sort.by] - b[sort.by]) || a.label.localeCompare(b.label);
  });

  return pinOtherRowsLast(sorted);
}

/**
 * The sort a header click asks for. The sorted column flips direction; another column starts
 * ascending for names and largest first for numbers.
 *
 * @param {{ sort: SeriesTableSort | null; by: SeriesTableSortKey }} options
 * @returns {SeriesTableSort}
 */
export function resolveNextSeriesTableSort({ sort, by }) {
  if (sort?.by === by) return { by, direction: sort.direction === "asc" ? "desc" : "asc" };

  return { by, direction: by === "label" ? "asc" : "desc" };
}

/**
 * The unit the value column prints in. `column` gives every row the unit and decimals of the
 * largest value on show; `row` returns null and lets each value pick its own.
 *
 * @param {{ rows: SeriesTableRow[]; units: string; unitScope: "column" | "row" }} options
 * @returns {ColumnUnit | null}
 */
export function resolveSeriesTableColumnUnit({ rows, units, unitScope }) {
  if (unitScope === "row") return null;

  return resolveColumnUnit({ values: rows.map((row) => row.value), units });
}

/**
 * @param {{ value: number; units: string; columnUnit: ColumnUnit | null }} options
 * @returns {string}
 */
export function formatSeriesTableValue({ value, units, columnUnit }) {
  return addUnits(value, units, { exact: true, unit: columnUnit?.unit, round: columnUnit?.round })
    .formatted;
}

/**
 * A share to one decimal. A share too small for it reads `<0.1%` rather than a zero it is not.
 *
 * @param {number} share
 * @returns {string}
 */
export function formatSeriesTableShare(share) {
  if (share > 0 && share < 0.1) return "<0.1%";

  return `${share.toFixed(1)}%`;
}
