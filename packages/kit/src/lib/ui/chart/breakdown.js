/**
 * Pure helpers for `ChartBreakdown`: rows in, rows out, no DOM. The component scrubs frames with
 * the pie's time-series state; these decide which groups it draws and what each frame reads.
 */

import { scaleLinear } from "d3-scale";
import { resolveShownLabel } from "./channels.js";
import { addUnits } from "./units.js";

/**
 * One group reduced over a frame: the number a pie slice would carry, drawn as a bar or a column.
 * `key` is the group's `z`, which tells groups apart; `label` is what it shows, from the caller's
 * `seriesLabels` or else the key. `drawn` is the value the mark is drawn at while it springs toward
 * `value` between frames; text always reads `value`. `color` is set once the breakdown has decided
 * the group's color.
 *
 * @typedef {{
 *   key: string;
 *   label: string;
 *   value: number;
 *   isOther?: boolean;
 *   drawn?: number;
 *   color?: import("../../utils/types.d.ts").Color;
 * }} BreakdownRow
 */

/**
 * `natural` keeps the order the groups first arrive in (hours 0 to 23, Monday to Sunday, a field by
 * label). `value` ranks biggest first and `lowest` smallest first, each folding the groups past
 * `maxSeries` into `Other`. `given` keeps the caller's groups in the caller's order exactly, for
 * groups already ranked and cut elsewhere (a server's shown series): nothing is ranked or folded.
 *
 * @typedef {"natural" | "value" | "lowest" | "given"} BreakdownOrder
 */

/**
 * `vertical` draws columns on the cartesian band scale, `horizontal` a list of bars. Left unset it
 * follows the order: natural order belongs to an ordinal axis (columns), every other order to a
 * ranked list (bars).
 *
 * @typedef {"vertical" | "horizontal"} BreakdownOrientation
 */

/**
 * What a bar's full track stands for. `largest`: the largest real group fills it and every other
 * bar is relative to that group. `total`: the track is 100% of the frame, so each bar is its share
 * and the empty track is what every other group holds.
 *
 * @typedef {"largest" | "total"} BreakdownBarScale
 */

/**
 * The pie's input: one reading per group (`z`) per frame (`x`), already read to a Date. `y: null`
 * is a gap: no reading for that group in that frame.
 *
 * @typedef {{ x: Date; y: number | null; z: string }} BreakdownSeriesRow
 */

/**
 * Which groups a breakdown draws, decided once over every frame in the range. `members` are group
 * keys drawn in this order in every frame, and `folded` all land in the one `Other` row keyed
 * `otherKey`.
 *
 * @typedef {{ members: string[]; folded: Set<string>; otherKey: string | null }} BreakdownMembership
 */

/**
 * @param {{ order: BreakdownOrder; orientation?: BreakdownOrientation }} options
 * @returns {BreakdownOrientation}
 */
export function resolveBreakdownOrientation({ order, orientation }) {
  if (orientation) return orientation;

  return order === "natural" ? "vertical" : "horizontal";
}

/**
 * Membership over the WHOLE range, as the app's server collapse decides it: value order ranks each
 * group by its range total biggest first, lowest order smallest first, and both fold everything
 * past `maxSeries` into `Other (N)`; natural order keeps every group in first-seen order, because a
 * time dimension is bounded and folding hours would cut holes in the day, and given order keeps the
 * caller's groups and order the same way. Deciding once is what keeps a group on its row while
 * playback moves the bars: ranking per frame would reshuffle the list every frame. Ties keep the
 * order the groups first appear in the rows (the sort is stable), so hours of equal total stay in
 * clock order rather than sorting as text.
 *
 * `otherSeries` names a group the caller already folded (a server's `Other (N)`). It is the Other
 * row under its own key: never ranked, never one of the `maxSeries`, and groups past `maxSeries`
 * fold into it. A value no row carries changes nothing.
 *
 * @param {{
 *   rows: BreakdownSeriesRow[];
 *   order: BreakdownOrder;
 *   maxSeries?: number;
 *   otherLabel?: string;
 *   otherSeries?: string;
 * }} options
 * @returns {BreakdownMembership}
 */
export function rankBreakdownMembers({
  rows,
  order,
  maxSeries,
  otherLabel = "Other",
  otherSeries
}) {
  /** @type {Map<string, number>} */
  const totals = new Map();

  for (const row of rows) totals.set(row.z, (totals.get(row.z) ?? 0) + (row.y ?? 0));

  /** @type {string | null} */
  let caller_other = null;

  if (otherSeries !== undefined && totals.has(otherSeries)) caller_other = otherSeries;

  const groups = [...totals.keys()].filter((group) => group !== caller_other);
  /** @type {string[]} */
  const caller_folded = caller_other === null ? [] : [caller_other];

  if (order === "natural" || order === "given") {
    return { members: groups, folded: new Set(caller_folded), otherKey: caller_other };
  }

  const direction = order === "lowest" ? -1 : 1;
  const ranked = groups.sort((a, b) => direction * ((totals.get(b) ?? 0) - (totals.get(a) ?? 0)));

  if (!maxSeries || ranked.length <= maxSeries) {
    return { members: ranked, folded: new Set(caller_folded), otherKey: caller_other };
  }

  const folded = ranked.slice(maxSeries);

  return {
    members: ranked.slice(0, maxSeries),
    folded: new Set([...folded, ...caller_folded]),
    otherKey: caller_other ?? `${otherLabel} (${folded.length})`
  };
}

/**
 * One frame's rows for a fixed membership: every member in its range order, then `Other` summing
 * this frame's folded groups. A member with no reading in the frame reads 0, so its row stays put;
 * the pie drops the slice instead. Each row shows its `seriesLabels` entry, else its key.
 *
 * @param {{
 *   frame: BreakdownSeriesRow[];
 *   membership: BreakdownMembership;
 *   seriesLabels?: Record<string, string>;
 * }} options
 * @returns {BreakdownRow[]}
 */
export function fillBreakdownFrame({ frame, membership, seriesLabels }) {
  /** @type {Map<string, number>} */
  const sums = new Map();
  let other_sum = 0;

  for (const row of frame) {
    if (row.y === null) continue;
    if (membership.folded.has(row.z)) other_sum += row.y;
    else sums.set(row.z, (sums.get(row.z) ?? 0) + row.y);
  }

  /** @type {BreakdownRow[]} */
  const rows = membership.members.map((key) => ({
    key,
    label: resolveShownLabel(seriesLabels, key),
    value: sums.get(key) ?? 0
  }));

  if (membership.otherKey) {
    rows.push({
      key: membership.otherKey,
      label: resolveShownLabel(seriesLabels, membership.otherKey),
      value: other_sum,
      isOther: true
    });
  }

  return rows;
}

/**
 * The extremes every frame of the range reaches once filled, for the one scale the frames share: a
 * bar that grows between frames means the value grew, not that the frame's largest group shrank.
 * `min` and `max` cover every row, `Other` included, and start from zero; `realMin` and `realMax`
 * leave `Other` out: the largest real group is what a full-length bar stands for, and natural-order
 * columns never draw `Other`.
 *
 * @param {{ frames: Iterable<BreakdownSeriesRow[]>; membership: BreakdownMembership }} options
 * @returns {{ min: number; max: number; realMin: number; realMax: number }}
 */
export function measureBreakdownRange({ frames, membership }) {
  let min = 0;
  let max = 0;
  let realMin = 0;
  let realMax = 0;

  for (const frame of frames) {
    for (const row of fillBreakdownFrame({ frame, membership })) {
      min = Math.min(min, row.value);
      max = Math.max(max, row.value);

      if (row.isOther) continue;

      realMin = Math.min(realMin, row.value);
      realMax = Math.max(realMax, row.value);
    }
  }

  return { min, max, realMin, realMax };
}

/**
 * The y domain a scrubbed column breakdown holds through playback: zero and the range's extremes,
 * rounded the way an auto axis rounds, so the labels stay put and a negative frame stays inside the
 * plot.
 *
 * @param {{ min: number; max: number }} range
 * @returns {[number, number]}
 */
export function resolveBreakdownColumnDomain({ min, max }) {
  const [lower, upper] = scaleLinear()
    .domain([Math.min(0, min), Math.max(0, max)])
    .nice(4)
    .domain();

  return [lower, upper];
}

/**
 * Re-projects 24 UTC hour buckets onto a clock `offset_minutes` ahead of UTC. A fractional offset
 * (India, +5:30) splits each bucket between the two local hours it straddles, so the day total
 * never changes. One offset holds for the whole range; rows that cross a DST change need each
 * timestamp bucketed in the viewer's zone instead.
 *
 * @param {number[]} utc_hour_values Index 0 is 00:00 to 01:00 UTC.
 * @param {number} offset_minutes Minutes AHEAD of UTC (the negation of `getTimezoneOffset()`).
 * @returns {number[]}
 */
export function shiftHourBuckets(utc_hour_values, offset_minutes) {
  const shift_hours = offset_minutes / 60;
  const whole_hours = Math.floor(shift_hours);
  const fraction = shift_hours - whole_hours;
  const local_values = Array.from({ length: 24 }, () => 0);

  utc_hour_values.forEach((value, utc_hour) => {
    const first_local_hour = (((utc_hour + whole_hours) % 24) + 24) % 24;

    local_values[first_local_hour] += value * (1 - fraction);

    if (fraction > 0) local_values[(first_local_hour + 1) % 24] += value * fraction;
  });

  return local_values;
}

/**
 * Percent of the whole, one decimal. A real but tiny share reads `<0.1%`, never `0.0%`, which would
 * say the group contributed nothing.
 *
 * @param {number} value
 * @param {number} total
 * @returns {string}
 */
export function formatShare(value, total) {
  if (total <= 0 || value === 0) return "0%";

  const percent = (value / total) * 100;

  if (percent > 0 && percent < 0.05) return "<0.1%";

  return `${percent.toFixed(1)}%`;
}

/**
 * @param {number} value
 * @param {string} units
 * @returns {string}
 */
export function formatBreakdownValue(value, units) {
  return addUnits(value, units, { exact: true })?.formatted ?? String(value);
}

/**
 * The line under a breakdown's label, read the way the pie reads its own: the hovered group's (by
 * key) value and its share of the frame, else the caller's caption, else `No data` for a frame
 * without a single reading, else the frame's total and name when there is a frame to scrub, else
 * the peak group (never `Other`) and the total. A frame still filling adds "(so far)" to the
 * hovered and frame lines, as the pie does. Shares are of the whole frame, `Other` included.
 *
 * `isOtherNamed` is for a breakdown that does not draw its `Other` row (natural-order columns have
 * no slot for it): the frame and peak lines then end with its label, value and share.
 *
 * @param {{
 *   rows: BreakdownRow[];
 *   hovered: string | null;
 *   caption?: string;
 *   units: string;
 *   frameLabel?: string;
 *   isSoFar?: boolean;
 *   isEmpty?: boolean;
 *   isOtherNamed?: boolean;
 * }} options
 * @returns {string}
 */
export function describeBreakdown({
  rows,
  hovered,
  caption,
  units,
  frameLabel,
  isSoFar,
  isEmpty,
  isOtherNamed
}) {
  const so_far = isSoFar ? " (so far)" : "";
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const hovered_row = hovered === null ? undefined : rows.find((row) => row.key === hovered);

  if (hovered_row && !isEmpty) {
    return `${hovered_row.label} · ${formatBreakdownValue(hovered_row.value, units)} · ${formatShare(hovered_row.value, total)}${so_far}`;
  }

  if (hovered !== null) {
    return `${hovered_row?.label ?? hovered} · no ${units || "value"}${so_far}`;
  }

  if (caption) return caption;
  if (isEmpty) return frameLabel ? `No data · ${frameLabel}${so_far}` : "No data";

  const other_row = isOtherNamed ? rows.find((row) => row.isOther) : undefined;
  let other_text = "";

  if (other_row) {
    other_text = ` · ${other_row.label}: ${formatBreakdownValue(other_row.value, units)} (${formatShare(other_row.value, total)})`;
  }

  if (frameLabel) {
    return `${formatBreakdownValue(total, units)} total · ${frameLabel}${so_far}${other_text}`;
  }

  const peak = rows.reduce(
    (best, row) => (!row.isOther && (best === null || row.value > best.value) ? row : best),
    /** @type {BreakdownRow | null} */ (null)
  );

  if (!peak) return "No data";

  return `Peak ${peak.label} · ${formatBreakdownValue(peak.value, units)} · ${formatBreakdownValue(total, units)} total${other_text}`;
}
