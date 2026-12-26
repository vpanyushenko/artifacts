import {
  buildCategories,
  buildSeries,
  downsampleSeries,
  foldSeriesTail,
  rankSeries,
  stackSeries
} from "./channels.js";
import { classifyUptimePriority } from "./uptimeRules.js";

/** @typedef {{ x: Date; y: number | null; z: string; empty?: boolean }} PreviewRow */

/**
 * @param {any[]} data
 * @returns {PreviewRow[]}
 */
export function normalizePreviewRows(data) {
  if (!Array.isArray(data)) return [];

  return data.flatMap((row) => {
    const x = row?.x instanceof Date ? row.x : new Date(row?.x);

    if (Number.isNaN(x.getTime())) return [];

    const y = typeof row?.y === "number" && Number.isFinite(row.y) ? row.y : null;

    return [{ ...row, x, y, z: String(row?.z ?? "Value") }];
  });
}

/**
 * @param {PreviewRow[]} rows
 * @param {{ maxSeries?: number; seriesOrder?: import("./chart.d.ts").ChartSeriesOrder }} [options]
 */
export function buildPreviewSeries(rows, options) {
  return resolvePreviewSeries(rows, options).series;
}

/**
 * The preview's series, biggest total first, or in the order the rows supply them when
 * `seriesOrder` is `given`; past `maxSeries` the tail folds into Other either way.
 *
 * @param {PreviewRow[]} rows
 * @param {{ maxSeries?: number; seriesOrder?: import("./chart.d.ts").ChartSeriesOrder }} [options]
 */
export function resolvePreviewSeries(rows, { maxSeries = 4, seriesOrder = "ranked" } = {}) {
  const built = buildSeries({ data: rows, x: "x", y: "y", z: "z", label: "Value" });
  const ordered =
    seriesOrder === "given"
      ? foldSeriesTail(built, { maxSeries })
      : rankSeries(built, { maxSeries });

  return downsampleSeries(ordered, { threshold: 400, target: 64 });
}

/**
 * A pie's categories: only positive totals, since a slice cannot be zero or negative.
 *
 * @param {PreviewRow[]} rows
 * @param {{
 *   maxCategories?: number;
 *   seriesOrder?: import("./chart.d.ts").ChartSeriesOrder;
 * }} [options]
 */
export function buildPreviewCategories(rows, { maxCategories = 5, seriesOrder = "ranked" } = {}) {
  const categories = buildCategories({ data: rows, value: "y", label: "z" }).filter(
    (category) => category.value > 0
  );

  return foldPreviewCategories(categories, { maxCategories, seriesOrder });
}

/**
 * Groups for a list (a breakdown's bars, a table's rows): every group holding a reading, measured
 * zero and negative totals included, biggest first (or as the rows supply them when `seriesOrder`
 * is `given`) and the tail folded into Other.
 *
 * @param {PreviewRow[]} rows
 * @param {{ maxGroups?: number; seriesOrder?: import("./chart.d.ts").ChartSeriesOrder }} [options]
 */
export function rankPreviewGroups(rows, { maxGroups = 5, seriesOrder = "ranked" } = {}) {
  return foldPreviewCategories(buildCategories({ data: rows, value: "y", label: "z" }), {
    maxCategories: maxGroups,
    seriesOrder
  });
}

/**
 * `buildCategories` keeps the order categories first appear in, which `given` keeps as it is.
 *
 * @param {import("./channels.js").ChartCategory[]} categories
 * @param {{ maxCategories: number; seriesOrder: import("./chart.d.ts").ChartSeriesOrder }} options
 */
function foldPreviewCategories(categories, { maxCategories, seriesOrder }) {
  const ranked =
    seriesOrder === "given"
      ? categories
      : [...categories].sort((a, b) => b.value - a.value || a.key.localeCompare(b.key));

  if (ranked.length <= maxCategories) return ranked;

  const kept = ranked.slice(0, maxCategories - 1);
  const folded = ranked.slice(maxCategories - 1);

  return [
    ...kept,
    {
      key: `Other (${folded.length})`,
      value: folded.reduce((sum, category) => sum + category.value, 0),
      row: folded[0].row
    }
  ];
}

/** @param {PreviewRow[]} rows @param {number} count */
export function samplePreviewRows(rows, count) {
  if (rows.length <= count) return rows;
  if (count <= 1) return [rows[rows.length - 1]];

  return Array.from({ length: count }, (_, index) => {
    const source = Math.round((index * (rows.length - 1)) / (count - 1));

    return rows[source];
  });
}

/** @param {PreviewRow[]} rows */
export function buildCalendarPreviewRows(rows) {
  /** @type {Map<number, PreviewRow>} */
  const totals = new Map();

  for (const row of rows) {
    const timestamp = row.x.getTime();
    const existing = totals.get(timestamp);

    if (!existing) {
      totals.set(timestamp, { ...row, z: "Total" });
    } else if (row.y !== null) {
      existing.y = (existing.y ?? 0) + row.y;
    }
  }

  return [...totals.values()].sort((a, b) => a.x.getTime() - b.x.getTime());
}

/**
 * @param {PreviewRow[]} rows
 * @param {{ match: import("./chart.d.ts").UptimeRuleMatch }[]} rules
 */
export function buildUptimePreviewRows(rows, rules) {
  if (!rules.length) {
    const first_series = rows[0]?.z;

    return rows
      .filter((row) => row.z === first_series)
      .sort((a, b) => a.x.getTime() - b.x.getTime());
  }

  /** @type {Map<number, { row: PreviewRow; priority: number }>} */
  const worst = new Map();

  for (const row of rows) {
    const timestamp = row.x.getTime();
    const priority = row.y === null || row.empty ? Infinity : classifyUptimePriority(row.y, rules);
    const existing = worst.get(timestamp);

    if (!existing || priority < existing.priority) worst.set(timestamp, { row, priority });
  }

  return [...worst.values()].map(({ row }) => row).sort((a, b) => a.x.getTime() - b.x.getTime());
}

/** @param {PreviewRow[]} rows @param {string} type @param {number | undefined} value */
export function hasPreviewData(rows, type, value) {
  if ((type === "stat" || type === "gauge") && Number.isFinite(value)) return true;

  return rows.some((row) => row.y !== null);
}

export { stackSeries };
