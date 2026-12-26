/** Channel accessors: a mark reads its values off the caller's own rows. */

import { getSeriesColor } from "../../utils/colors.js";
import { detectBucketInterval } from "./buckets.js";

/**
 * A channel is either a key to read off each row, or a function computing the value. Functions
 * receive the index so a mark can derive a value from position.
 *
 * @typedef {string | ((row: any, index: number) => any)} Channel
 */

/**
 * `projected` marks a reading the chart FITTED rather than measured, and `lo`/`hi` carry its
 * interval. Only forecasting marks set them; everything else leaves them undefined and the tooltip
 * renders exactly as before.
 *
 * @typedef {{
 *   x: Date;
 *   y: number | null;
 *   row: any;
 *   projected?: boolean;
 *   lo?: number | null;
 *   hi?: number | null;
 * }} ChartPoint
 */

/**
 * `color` is set when the CALLER pinned one. Semantic colour coding — gray means volume, red means
 * errors — cannot survive auto-assignment, which reorders whenever a series appears or disappears.
 *
 * @typedef {{
 *   key: string;
 *   points: ChartPoint[];
 *   isOther?: boolean;
 *   derivedFrom?: string;
 *   warn?: boolean;
 *   verdict?: import("./trendVerdict.js").TrendVerdict | null;
 *   color?: import("../../utils/types.d.ts").SeriesColor;
 * }} ChartSeries
 */

/**
 * @param {Channel | undefined} channel
 * @returns {(row: any, index: number) => any}
 */
export function toAccessor(channel) {
  if (typeof channel === "function") return channel;
  if (typeof channel === "string") return (row) => row?.[channel];

  return () => undefined;
}

/**
 * Coerce a raw x value to a Date. Callers hand over Dates, epoch numbers, or ISO strings depending
 * on where the rows came from (an API response carries strings), and a mark should not care which.
 *
 * @param {unknown} value
 * @returns {Date | null}
 */
function toDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "number" || typeof value === "string") {
    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  return null;
}

/**
 * The series name a mark uses when the caller gave none: the y channel, so two marks reading
 * different columns off one array do not collapse into one key.
 *
 * @param {Channel} y
 * @returns {string}
 */
export function defaultSeriesLabel(y) {
  return typeof y === "string" ? y : "value";
}

/**
 * The name a series (or a band category) shows. It is identified by its key, its `z` or its `x`;
 * `labels` maps a key to the label shown in its place, so two series that share a label stay two
 * series. A key with no entry shows itself.
 *
 * @param {Record<string, string> | undefined} labels
 * @param {string} key
 * @returns {string}
 */
export function resolveShownLabel(labels, key) {
  // Own keys only: a series keyed `constructor` must not read the object's prototype.
  if (labels && Object.prototype.hasOwnProperty.call(labels, key)) return labels[key];

  return key;
}

/**
 * Split rows into one series per distinct `z` value, reading x and y through their channels.
 *
 * A non-finite y becomes `null` rather than 0, which is the gap-vs-measured-zero distinction the
 * shipped chart already carries: renderers break the line at a gap and draw nothing, while a
 * measured 0 draws a mark sitting on the baseline.
 *
 * Series come out in the order their keys first appear in the rows, which is the order a chart
 * whose `seriesOrder` is `given` keeps.
 *
 * @param {{ data: any[]; x: Channel; y: Channel; z?: Channel; label: string }} opts
 * @returns {ChartSeries[]}
 */
export function buildSeries({ data, x, y, z, label }) {
  if (!Array.isArray(data) || !data.length) return [];

  const read_x = toAccessor(x);
  const read_y = toAccessor(y);
  const read_z = z === undefined ? null : toAccessor(z);

  /** @type {Map<string, ChartSeries>} */
  const by_key = new Map();

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const time = toDate(read_x(row, i));

    if (!time) continue;

    // A row whose z is missing falls back to the mark's label. Coercing it instead put series
    // literally named "null" and "undefined" in the legend and tooltip.
    const raw_key = read_z ? read_z(row, i) : null;
    const key = raw_key === null || raw_key === undefined ? label : String(raw_key);
    let series = by_key.get(key);

    if (!series) {
      series = { key, points: [] };
      by_key.set(key, series);
    }

    const value = read_y(row, i);

    series.points.push({
      x: time,
      y: typeof value === "number" && Number.isFinite(value) ? value : null,
      row
    });
  }

  for (const series of by_key.values()) {
    series.points.sort((a, b) => a.x.getTime() - b.x.getTime());
  }

  return Array.from(by_key.values());
}

/**
 * What a mark reads, given what it declared and what its container declared.
 *
 * A mark that brings its own `data` reads its OWN columns: the container's channels describe rows
 * this mark never sees, so inheriting `x="timestamp"` onto `{ x, value }` overlay rows drops every
 * one of them for having no date.
 *
 * On a band scale the x channel is read through `toBandChannel`, whichever rows it reads, so a mark
 * drawing categories needs nothing band-specific of its own. `downsample` is false there: the time
 * grid bins positions into fractional-millisecond centres, which would fold neighbouring categories
 * into one slot.
 *
 * @param {{
 *   data?: any[];
 *   x?: Channel;
 *   z?: Channel;
 *   defaults: {
 *     data: any[];
 *     x: Channel;
 *     z?: Channel;
 *     categoryIndex?: Map<string, number> | null;
 *   };
 * }} opts
 * @returns {{ data: any[]; x: Channel; z?: Channel; downsample: boolean }}
 */
export function resolveChannels({ data, x, z, defaults }) {
  const own = data !== undefined;
  const x_channel = x ?? (own ? "x" : defaults.x);

  return {
    data: data ?? defaults.data,
    x: defaults.categoryIndex ? toBandChannel(x_channel, defaults.categoryIndex) : x_channel,
    z: z ?? (own ? undefined : defaults.z),
    downsample: !defaults.categoryIndex
  };
}

/**
 * The categories of a band x axis, in axis order: the stated ones first, then every other value the
 * rows carry, in the order they first appear. Appending rather than dropping keeps a row whose
 * category was left off the list on the chart, where the extra column shows the omission.
 *
 * @param {{ data: any[]; x: Channel; categories?: (string | number)[] }} opts
 * @returns {string[]}
 */
export function collectCategories({ data, x, categories }) {
  /** @type {Set<string>} */
  const seen = new Set((categories ?? []).map(String));
  const read_x = toAccessor(x);

  if (Array.isArray(data)) {
    for (let i = 0; i < data.length; i++) {
      const value = read_x(data[i], i);

      if (value !== null && value !== undefined) seen.add(String(value));
    }
  }

  return Array.from(seen);
}

/**
 * Reads a category as the instant `new Date(position)`, its position on the band axis. Ranking,
 * stacking and the hover all key points by time, so carrying the position as one lets every mark
 * draw categories unchanged; the container's `xAt` and `xEdges` read the position back. A value
 * outside the axis' categories is skipped, as an unreadable date is.
 *
 * @param {Channel} channel
 * @param {Map<string, number>} category_index
 * @returns {(row: any, index: number) => Date | null}
 */
export function toBandChannel(channel, category_index) {
  const read_x = toAccessor(channel);

  return (row, index) => {
    const value = read_x(row, index);

    if (value === null || value === undefined) return null;

    const position = category_index.get(String(value));

    return position === undefined ? null : new Date(position);
  };
}

/**
 * Reads the caller's rows through channels into the `{ x, y, z }` triple the self-contained
 * families (calendar, uptime, the minimap) already work in.
 *
 * The original row is SPREAD rather than replaced: uptime reads `empty` straight off the row, and a
 * replaced row loses it. With no channel given the input is passed through untouched.
 *
 * @param {{ data: any[]; x?: Channel; y?: Channel; z?: Channel }} opts
 * @returns {any[]}
 */
export function normalizeRows({ data, x, y, z }) {
  if (!Array.isArray(data) || !data.length) return [];
  if (x === undefined && y === undefined && z === undefined) return data;

  const read_x = toAccessor(x ?? "x");
  const read_y = toAccessor(y ?? "y");
  const read_z = toAccessor(z ?? "z");

  const rows = [];

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const time = toDate(read_x(row, i));

    if (!time) continue;

    const value = read_y(row, i);

    rows.push({
      ...row,
      x: time,
      y: typeof value === "number" && Number.isFinite(value) ? value : null,
      z: String(read_z(row, i) ?? "")
    });
  }

  return rows;
}

/**
 * One category's total. `row` is the FIRST contributing row, kept for the same reason points keep
 * theirs: a tooltip may want a field that was never mapped to a channel.
 *
 * @typedef {{ key: string; value: number; row: any }} ChartCategory
 */

/**
 * Collapse rows into one entry per distinct label, summing values. Repeated labels SUM rather than
 * overwrite: a pie fed raw rows is being asked to total them by category, and pre-aggregated rows
 * make the sum a no-op.
 *
 * @param {{ data: any[]; value: Channel; label: Channel }} opts
 * @returns {ChartCategory[]}
 */
export function buildCategories({ data, value, label }) {
  if (!Array.isArray(data) || !data.length) return [];

  const read_value = toAccessor(value);
  const read_label = toAccessor(label);

  /** @type {Map<string, ChartCategory>} */
  const by_key = new Map();

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const raw = read_value(row, i);

    if (typeof raw !== "number" || !Number.isFinite(raw)) continue;

    const key = String(read_label(row, i) ?? "");
    const existing = by_key.get(key);

    if (existing) existing.value += raw;
    else by_key.set(key, { key, value: raw, row });
  }

  return Array.from(by_key.values());
}

/**
 * Rank series by total and fold the tail into one `Other (N)` row.
 *
 * Ranking by total, ties broken on key, is what stops a poll that returns rows in a different order
 * from reshuffling every band and swapping every colour. `Other` sorts last and carries `isOther`
 * rather than being recognised by its name.
 *
 * @param {ChartSeries[]} series
 * @param {{ maxSeries?: number; otherLabel?: string }} [opts]
 * @returns {ChartSeries[]}
 */
export function rankSeries(series, { maxSeries, otherLabel = "Other" } = {}) {
  if (series.length <= 1) return series;

  /** @type {Map<string, number>} */
  const totals = new Map(
    series.map((one) => [one.key, one.points.reduce((sum, point) => sum + (point.y ?? 0), 0)])
  );

  const ordered = [...series].sort((a, b) => {
    const difference = (totals.get(b.key) ?? 0) - (totals.get(a.key) ?? 0);

    return difference !== 0 ? difference : a.key.localeCompare(b.key);
  });

  return foldSeriesTail(ordered, { maxSeries, otherLabel });
}

/**
 * Keep the first `maxSeries` series in the order given and fold the rest into one `Other (N)` row.
 * The given order is the caller's: `rankSeries` passes its ranking, a chart whose `seriesOrder` is
 * `given` passes the order the series' keys first appear in its rows.
 *
 * @param {ChartSeries[]} ordered
 * @param {{ maxSeries?: number; otherLabel?: string }} [opts]
 * @returns {ChartSeries[]}
 */
export function foldSeriesTail(ordered, { maxSeries, otherLabel = "Other" } = {}) {
  if (!maxSeries || ordered.length <= maxSeries) return ordered;

  const kept = ordered.slice(0, maxSeries);
  const folded = ordered.slice(maxSeries);

  /**
   * Folded positives and negatives accumulate SEPARATELY: summed together, a tail of +100 and -90
   * collapses to one +10 band, the cancellation diverging stacking exists to prevent.
   *
   * @param {(point: number) => boolean} keep
   */
  function foldTail(keep) {
    /** @type {Map<number, { x: Date; total: number; measured: number; row: any }>} */
    const by_time = new Map();

    for (const one of folded) {
      for (const point of one.points) {
        if (point.y !== null && !keep(point.y)) continue;

        const ms = point.x.getTime();
        let bucket = by_time.get(ms);

        if (!bucket) {
          bucket = { x: point.x, total: 0, measured: 0, row: point.row };
          by_time.set(ms, bucket);
        }

        if (point.y === null) continue;

        bucket.total += point.y;
        bucket.measured += 1;
      }
    }

    // A timestamp where every folded series was a gap stays a gap. Summing gaps as zero would draw
    // a floor under the stack that no series actually measured.
    return Array.from(by_time.values())
      .sort((a, b) => a.x.getTime() - b.x.getTime())
      .map((bucket) => ({
        x: bucket.x,
        y: bucket.measured ? bucket.total : null,
        row: bucket.row
      }));
  }

  const has_negative = folded.some((one) => one.points.some((point) => (point.y ?? 0) < 0));

  if (!has_negative) {
    return [...kept, { key: `${otherLabel} (${folded.length})`, isOther: true, points: foldTail(() => true) }]; // prettier-ignore
  }

  return [
    ...kept,
    { key: `${otherLabel} (${folded.length})`, isOther: true, points: foldTail((y) => y >= 0) },
    { key: `${otherLabel} (${folded.length}, negative)`, isOther: true, points: foldTail((y) => y < 0) } // prettier-ignore
  ];
}

/**
 * A stacked point keeps its RAW `y` alongside the band it occupies, so the tooltip can report what
 * this series contributed rather than the cumulative total.
 *
 * @typedef {ChartPoint & { y0: number; y1: number }} ChartStackedPoint
 *
 * @typedef {{ key: string; points: ChartStackedPoint[] }} ChartStackedSeries
 */

/**
 * Stack series on top of each other in declaration order.
 *
 * DIVERGING: positives accumulate upward from zero and negatives downward, so +5 and -3 draw two
 * bars rather than netting to one at +2. Gaps occupy no band.
 *
 * @param {ChartSeries[]} series
 * @returns {ChartStackedSeries[]}
 */
export function stackSeries(series) {
  /** @type {Map<number, { positive: number; negative: number }>} */
  const offsets = new Map();

  return series.map((one) => ({
    key: one.key,
    points: one.points.map((point) => {
      const ms = point.x.getTime();
      let offset = offsets.get(ms);

      if (!offset) {
        offset = { positive: 0, negative: 0 };
        offsets.set(ms, offset);
      }

      if (point.y === null) return { ...point, y0: 0, y1: 0 };

      if (point.y >= 0) {
        const base = offset.positive;

        offset.positive += point.y;
        return { ...point, y0: base, y1: offset.positive };
      }

      const top = offset.negative;

      offset.negative += point.y;
      return { ...point, y0: offset.negative, y1: top };
    })
  }));
}

/**
 * Extent of the stacked BANDS, which is what the axis has to cover. Taking the extent of the raw
 * values instead would size the axis to the tallest single series and clip every stack above it.
 *
 * @param {ChartStackedSeries[]} series
 * @returns {[number, number] | null}
 */
export function stackedExtent(series) {
  let lo = Infinity;
  let hi = -Infinity;

  for (const one of series) {
    for (const point of one.points) {
      if (point.y === null) continue;
      if (point.y0 < lo) lo = point.y0;
      if (point.y1 > hi) hi = point.y1;
    }
  }

  return Number.isFinite(lo) && Number.isFinite(hi) ? [lo, hi] : null;
}

/** Flat-point count above which a mark bins its rows. */
export const DOWNSAMPLE_THRESHOLD = 10000;

/**
 * Bin each series down to at most `target` points by averaging.
 *
 * Gaps are SKIPPED rather than averaged in as zeros, so a bin that is entirely gaps stays a gap.
 * Binning destroys row spacing, which bucket detection reads, so a binned mark reports
 * `downsampled` and the container falls back to continuous geometry.
 *
 * @param {ChartSeries[]} series
 * @param {{ threshold?: number; target?: number }} [opts]
 * @returns {{ series: ChartSeries[]; downsampled: boolean }}
 */
export function downsampleSeries(series, { threshold = DOWNSAMPLE_THRESHOLD, target = 200 } = {}) {
  const total = series.reduce((count, one) => count + one.points.length, 0);

  if (total <= threshold) return { series, downsampled: false };

  // Nothing to bin: the threshold counts every series together, so fifty short series can cross it
  // while each one is already under `target`.
  if (!series.some((one) => one.points.length > target)) {
    return { series, downsampled: false };
  }

  // EVERY series bins onto ONE shared time grid, including the short ones that would survive
  // untouched. `stackSeries` keys its offsets on the exact millisecond, so a series left at raw
  // timestamps beside one moved to bin centres stacks against nothing.
  let grid_start = Infinity;
  let grid_end = -Infinity;

  for (const one of series) {
    for (const point of one.points) {
      const ms = point.x.getTime();

      if (ms < grid_start) grid_start = ms;
      if (ms > grid_end) grid_end = ms;
    }
  }

  if (!Number.isFinite(grid_start) || grid_end <= grid_start) {
    return { series, downsampled: false };
  }

  const bin_ms = (grid_end - grid_start) / target;

  const binned = series.map((one) => {
    /** @type {Map<number, ChartPoint[]>} */
    const bins = new Map();

    for (const point of one.points) {
      const index = Math.min(target - 1, Math.floor((point.x.getTime() - grid_start) / bin_ms));
      const bin = bins.get(index);

      if (bin) bin.push(point);
      else bins.set(index, [point]);
    }

    /** @type {ChartPoint[]} */
    const points = [];

    for (const index of [...bins.keys()].sort((a, b) => a - b)) {
      const bin = /** @type {ChartPoint[]} */ (bins.get(index));
      const measured = bin.filter((point) => point.y !== null);
      const middle = bin[bin.length >> 1];

      points.push({
        // The bin's own centre, shared by every series, is what keeps stacked bands aligned.
        x: new Date(grid_start + (index + 0.5) * bin_ms),
        y: measured.length
          ? measured.reduce((sum, point) => sum + (point.y ?? 0), 0) / measured.length
          : null,
        row: middle.row
      });
    }

    // Spread rather than rebuild: `color` and `derivedFrom` decide the palette slot and the trend
    // pairing, so dropping them recolours a chart purely because it got big enough to bin.
    return { ...one, points };
  });

  return { series: binned, downsampled: true };
}

/** @typedef {{ key: string; start: Date; end: Date; row: any }} ChartSpan */

/**
 * Time SPANS rather than points: the gantt family's shape. A span whose end precedes its start is
 * dropped, since drawing it as a mirrored bar hides the bad duration.
 *
 * @param {{ data: any[]; start: Channel; end: Channel; label: Channel }} opts
 * @returns {ChartSpan[]}
 */
export function buildSpans({ data, start, end, label }) {
  if (!Array.isArray(data) || !data.length) return [];

  const read_start = toAccessor(start);
  const read_end = toAccessor(end);
  const read_label = toAccessor(label);

  /** @type {ChartSpan[]} */
  const spans = [];

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const from = toDate(read_start(row, i));
    const to = toDate(read_end(row, i));

    if (!from || !to || to.getTime() < from.getTime()) continue;

    spans.push({ key: String(read_label(row, i) ?? ""), start: from, end: to, row });
  }

  return spans;
}

/** @typedef {{ key: string; categories: ChartCategory[] }} ChartCategoryGroup */

/**
 * One set of categories per `z` group: the radar family's shape. Missing combinations fill with
 * zero, because a polygon short a vertex closes across the gap and reads as a different shape.
 *
 * @param {{ data: any[]; value: Channel; axis: Channel; z: Channel }} opts
 * @returns {{ axes: string[]; groups: ChartCategoryGroup[] }}
 */
export function buildCategoryGroups({ data, value, axis, z }) {
  if (!Array.isArray(data) || !data.length) return { axes: [], groups: [] };

  const read_value = toAccessor(value);
  const read_axis = toAccessor(axis);
  const read_z = toAccessor(z);

  /** @type {string[]} */
  const axes = [];
  /** @type {Map<string, Map<string, ChartCategory>>} */
  const by_group = new Map();

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const axis_key = String(read_axis(row, i) ?? "");
    const group_key = String(read_z(row, i) ?? "");
    const raw = read_value(row, i);

    if (!axes.includes(axis_key)) axes.push(axis_key);

    let group = by_group.get(group_key);

    if (!group) {
      group = new Map();
      by_group.set(group_key, group);
    }

    group.set(axis_key, {
      key: axis_key,
      value: typeof raw === "number" && Number.isFinite(raw) ? raw : 0,
      row
    });
  }

  const groups = Array.from(by_group.entries()).map(([key, group]) => ({
    key,
    categories: axes.map(
      (axis_key) => group.get(axis_key) ?? { key: axis_key, value: 0, row: null }
    )
  }));

  return { axes, groups };
}

/**
 * @typedef {{
 *   key: string;
 *   label: string;
 *   depth: number;
 *   value: number;
 *   start: number;
 *   end: number;
 *   row: any;
 * }} ChartHierarchyNode
 */

/**
 * Flatten path-shaped rows into positioned hierarchy nodes: the sunburst family's shape. `start`
 * and `end` are FRACTIONS of the whole (0..1) rather than angles, so the same tree draws as a
 * sunburst, an icicle, or a treemap. Parents are sized by the sum of their leaves.
 *
 * @param {{ data: any[]; path: Channel; value: Channel }} opts
 * @returns {ChartHierarchyNode[]}
 */
export function buildHierarchy({ data, path, value }) {
  if (!Array.isArray(data) || !data.length) return [];

  const read_path = toAccessor(path);
  const read_value = toAccessor(value);

  /** @type {Map<string, { label: string; depth: number; value: number; row: any }>} */
  const totals = new Map();

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const raw = read_value(row, i);

    if (typeof raw !== "number" || !Number.isFinite(raw)) continue;

    const segments = read_path(row, i);
    const parts = Array.isArray(segments)
      ? segments.map(String)
      : String(segments ?? "").split("/");

    // Every ancestor accumulates the leaf's value, so a parent is always the sum of its children.
    for (let depth = 0; depth < parts.length; depth++) {
      const key = parts.slice(0, depth + 1).join("/");
      const existing = totals.get(key);

      if (existing) existing.value += raw;
      else totals.set(key, { label: parts[depth], depth, value: raw, row });
    }
  }

  // Sorting by key keeps every child adjacent to its parent's own range, which is what lets the
  // sweep below be assigned by a single ordered walk instead of a recursive layout.
  const ordered = Array.from(totals.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  const root_total = ordered
    .filter(([, node]) => node.depth === 0)
    .reduce((sum, [, node]) => sum + node.value, 0);

  if (root_total <= 0) return [];

  /** @type {Map<string, number>} */
  const cursors = new Map();
  /** @type {ChartHierarchyNode[]} */
  const nodes = [];

  for (const [key, node] of ordered) {
    const parent_key = key.split("/").slice(0, -1).join("/");
    const start = cursors.get(parent_key) ?? (parent_key ? 0 : 0);
    const width = node.value / root_total;

    nodes.push({ key, label: node.label, depth: node.depth, value: node.value, start, end: start + width, row: node.row }); // prettier-ignore
    cursors.set(parent_key, start + width);

    if (!cursors.has(key)) cursors.set(key, start);
  }

  return nodes;
}

/**
 * Numeric extent across every series, ignoring gaps.
 *
 * Returns `null` when there is nothing measurable, so the domain resolver can tell "no data" apart
 * from "all zeros" — the two want different axes.
 *
 * @param {ChartSeries[]} series
 * @returns {[number, number] | null}
 */
export function valueExtent(series) {
  let lo = Infinity;
  let hi = -Infinity;

  for (const one of series) {
    for (const point of one.points) {
      if (point.y === null) continue;
      if (point.y < lo) lo = point.y;
      if (point.y > hi) hi = point.y;
    }
  }

  return Number.isFinite(lo) && Number.isFinite(hi) ? [lo, hi] : null;
}

/**
 * Everything a cartesian mark needs from its channels, in one pass: build, bin, stack, measure.
 *
 * Shared so line, area, and column cannot drift apart on any of it, and so a mark that stacks
 * reports the extent of its BANDS while one that does not reports its raw values. The container
 * unions whatever each mark reports, which is what lets a stacked mark and a plain one share an
 * axis without either being clipped.
 *
 * Order of operations matters and is not arbitrary: ORDER before stacking, because the series order
 * (ranked by total, or as given) decides stack order; downsample before stacking too, so bands are
 * computed over the points that are actually drawn rather than over rows that get binned away
 * afterwards.
 *
 * @param {{
 *   data: any[];
 *   x: Channel;
 *   y: Channel;
 *   z?: Channel;
 *   label: string;
 *   color?: import("../../utils/types.d.ts").SeriesColor | string | Record<string, string>;
 *   stack?: boolean;
 *   maxSeries?: number;
 *   otherLabel?: string;
 *   seriesOrder?: import("./chart.d.ts").ChartSeriesOrder;
 *   downsample?: boolean;
 * }} opts
 * @returns {{
 *   series: ChartSeries[];
 *   stacked: ChartStackedSeries[] | null;
 *   extent: [number, number] | null;
 *   downsampled: boolean;
 *   interval: import("./chart.d.ts").ChartBucketInterval | null;
 * }}
 */
export function resolveMark({
  data,
  x,
  y,
  z,
  label,
  color,
  stack = false,
  maxSeries,
  otherLabel,
  seriesOrder = "ranked",
  downsample = true
}) {
  const built = buildSeries({ data, x, y, z, label });
  const ordered = applyColor(
    seriesOrder === "given"
      ? foldSeriesTail(built, { maxSeries, otherLabel })
      : rankSeries(built, { maxSeries, otherLabel }),
    color
  );

  // Opt-out exists for marks that COMPUTE from the series rather than draw it. Binning is a
  // rendering optimisation, and letting it reach a statistical fit means crossing the threshold
  // silently changes the answer.
  const { series, downsampled } = downsample
    ? downsampleSeries(ordered)
    : { series: ordered, downsampled: false };

  const stacked = stack ? stackSeries(series) : null;

  return {
    series,
    stacked,
    extent: stacked ? stackedExtent(stacked) : valueExtent(series),
    downsampled,
    // Detected from THIS mark's own timestamps. A container-wide detection over the union cannot
    // describe marks of different cadence: an hourly overlay on daily columns makes the union look
    // hourly, and the daily bars then each claim a one-hour span.
    interval: downsampled ? null : detectBucketInterval(collectTimes(series))
  };
}

/**
 * Stamps caller-pinned colours onto the series that asked for them.
 *
 * A single `color` pins a mark drawing ONE series; a map pins each series a `z`-split mark
 * produced. Both spellings are needed and neither subsumes the other: `<ChartColumn color="gray"
 * />` is the common case, while a latency mark splitting into p50 and p99 needs each named. A key
 * with no matching series is ignored rather than erroring, because a group-by returns whatever the
 * data contained and a caller cannot know every value up front.
 *
 * Values are resolved through `getColor`, so a caller holding palette entries typed as plain
 * strings — which is how every app builds them — does not have to narrow them to `Color` first, and
 * an unrecognised name lands on a real colour instead of an undefined class.
 *
 * @param {ChartSeries[]} series
 * @param {import("../../utils/types.d.ts").SeriesColor
 *   | string
 *   | Record<string, string>
 *   | undefined} color
 * @returns {ChartSeries[]}
 */
function applyColor(series, color) {
  if (!color) return series;

  if (typeof color === "string") {
    // One colour across a multi-series mark would paint every series identically, which is worse
    // than the rotation it replaced. It pins only when there is one series to pin.
    return series.length === 1 ? [{ ...series[0], color: getSeriesColor(color) }] : series;
  }

  return series.map((one) =>
    color[one.key] ? { ...one, color: getSeriesColor(color[one.key]) } : one
  );
}

/**
 * Every distinct timestamp across the given series, ascending. The x domain spans the union of all
 * marks, so a mark with its own data (a deploy overlay, a second metric) widens the axis rather
 * than being silently clipped to the first mark's range.
 *
 * @param {ChartSeries[]} series
 * @returns {Date[]}
 */
export function collectTimes(series) {
  /** @type {Map<number, Date>} */
  const seen = new Map();

  for (const one of series) {
    for (const point of one.points) {
      const ms = point.x.getTime();

      if (!seen.has(ms)) seen.set(ms, point.x);
    }
  }

  return Array.from(seen.keys())
    .sort((a, b) => a - b)
    .map((ms) => /** @type {Date} */ (seen.get(ms)));
}
