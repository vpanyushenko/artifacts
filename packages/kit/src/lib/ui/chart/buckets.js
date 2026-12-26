/**
 * Calendar-bucket detection and geometry for time series charts.
 *
 * A bucketed series is one whose x values are calendar boundaries rather than arbitrary instants:
 * month starts, day starts, hour starts, minute starts. Such a series describes _spans_, not
 * points. The March value covers all of March, so the chart should draw it across March and label
 * it "Mar" rather than centering it on the instant "March 1" and labelling it "Mar. 1".
 *
 * Nothing here is domain-specific. Granularity is inferred from the timestamps themselves, so any
 * caller that hands the chart calendar-aligned data gets bucket rendering without opting in, and a
 * caller with irregular instants keeps continuous rendering.
 *
 * Boundaries are evaluated in the calendar the buckets were cut in: UTC for Tailglow's rollups, or
 * the viewer's own zone for a caller that buckets by the viewer's days (`detectBucketCalendar`).
 * Reading a bucket in the other calendar slides it off its own boundary and names the wrong day.
 */

import { DateTime } from "luxon";
import { X_CHAR_PX, X_LABEL_GAP_PX } from "./axis.js";

/** @typedef {import("./chart.d.ts").ChartBucketInterval} ChartBucketInterval */
/** @typedef {"utc" | "local"} ChartBucketCalendar */

/**
 * Coarsest first. Detection walks this order and takes the first unit that fits, so a series of
 * month starts reads as months rather than as the days/hours/minutes it also technically aligns
 * to.
 *
 * `min_span_ms` is the SHORTEST possible span of one bucket (February for months, a DST-shortened
 * day for days). It gates detection: consecutive buckets must sit at least one bucket apart, which
 * is what stops a daily series that happens to land on month starts from reading as monthly.
 *
 * @type {{ interval: ChartBucketInterval; min_span_ms: number }[]}
 */
const BUCKET_UNITS = [
  { interval: "month", min_span_ms: 28 * 24 * 60 * 60 * 1000 },
  { interval: "day", min_span_ms: 23 * 60 * 60 * 1000 },
  { interval: "hour", min_span_ms: 60 * 60 * 1000 },
  { interval: "minute", min_span_ms: 60 * 1000 }
];

/**
 * Every interval a chart takes. A week is declared, never detected: a daily series of one point, or
 * one whose days all fall on Mondays, would otherwise read as weeks. Luxon's weeks are ISO weeks,
 * Monday to Monday, as the axis ticks them.
 *
 * @type {ChartBucketInterval[]}
 */
const BUCKET_INTERVALS = ["minute", "hour", "day", "week", "month"];

/** @param {unknown} interval @returns {interval is ChartBucketInterval} */
export function isBucketInterval(interval) {
  return BUCKET_INTERVALS.some((candidate) => candidate === interval);
}

/**
 * Day, week and month buckets are calendar dates, named in the calendar they were cut in; hour and
 * minute buckets are instants.
 *
 * @param {ChartBucketInterval | null | undefined} interval
 * @returns {boolean}
 */
export function isCalendarDateInterval(interval) {
  return interval === "day" || interval === "week" || interval === "month";
}

/**
 * @param {Date} date
 * @param {ChartBucketInterval} interval
 * @param {ChartBucketCalendar} calendar
 * @returns {boolean} True when `date` sits exactly on a boundary of `interval` in `calendar`
 */
function isAlignedToBucket(date, interval, calendar) {
  return floorToBucket(date, interval, calendar).getTime() === date.getTime();
}

/**
 * Start of the bucket containing `date`.
 *
 * @param {Date} date
 * @param {ChartBucketInterval} interval
 * @param {ChartBucketCalendar} [calendar]
 * @returns {Date}
 */
export function floorToBucket(date, interval, calendar = "utc") {
  return DateTime.fromJSDate(date).setZone(calendar).startOf(interval).toJSDate();
}

/**
 * End of the bucket containing `date` — equivalently, the start of the next bucket. Exclusive: a
 * month bucket for June ends at July 1, which is June's end and July's start.
 *
 * Note this is deliberately not a "round up" helper. Rounding an instant that already sits on a
 * boundary would return that same instant, collapsing the final bucket to zero width.
 *
 * @param {Date} date
 * @param {ChartBucketInterval} interval
 * @param {ChartBucketCalendar} [calendar]
 * @returns {Date}
 */
export function bucketEndFor(date, interval, calendar = "utc") {
  return DateTime.fromJSDate(date)
    .setZone(calendar)
    .startOf(interval)
    .plus({ [interval]: 1 })
    .toJSDate();
}

/**
 * Every bucket start from `start` up to (not including) `end`.
 *
 * Steps with `bucketEndFor` rather than adding a fixed millisecond span, so calendar-irregular
 * intervals stay correct: stepping a month by 30 days drifts into the wrong bucket by March.
 *
 * Callers use this to render a declared RANGE rather than only the buckets that carry data. A strip
 * drawn from its data alone cannot say whether the gap at the end is an outage or the end of the
 * window, which is the whole reason a status strip needs its range.
 *
 * A range past `MAX_ENUMERATED_BUCKETS` (a minute interval over a year is half a million cells)
 * returns no buckets, so the caller falls back to its data. Returning the first buckets that fit
 * would draw only the start of the range and drop every later observation.
 *
 * @param {Date} start
 * @param {Date} end Exclusive.
 * @param {ChartBucketInterval} interval
 * @returns {Date[]}
 */
export function enumerateBuckets(start, end, interval) {
  if (!(start instanceof Date) || !(end instanceof Date)) return [];
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];
  if (end <= start) return [];

  /** @type {Date[]} */
  const buckets = [];
  let cursor = floorToBucket(start, interval);

  while (cursor < end) {
    if (buckets.length === MAX_ENUMERATED_BUCKETS) return [];

    buckets.push(cursor);
    cursor = bucketEndFor(cursor, interval);
  }

  return buckets;
}

const MAX_ENUMERATED_BUCKETS = 20000;

/**
 * @param {Date} date
 * @param {ChartBucketInterval | null} interval
 * @param {Date} now
 * @returns {boolean}
 */
export function isBucketInProgress(date, interval, now) {
  if (!interval) return false;

  const now_ms = now.getTime();

  return (
    floorToBucket(date, interval).getTime() <= now_ms &&
    now_ms < bucketEndFor(date, interval).getTime()
  );
}

/**
 * Midpoint of the bucket containing `date`.
 *
 * Every mark the chart draws for a bucket is anchored here: the column's center, the line/area
 * vertex, the trend vertex, the hover crosshair, and the axis label. Sharing one anchor is what
 * keeps a line overlay sitting on top of its bars instead of drifting to a bucket edge.
 *
 * @param {Date} date
 * @param {ChartBucketInterval} interval
 * @param {ChartBucketCalendar} [calendar]
 * @returns {Date}
 */
export function bucketCenterFor(date, interval, calendar = "utc") {
  const start = floorToBucket(date, interval, calendar);
  const end = bucketEndFor(start, interval, calendar);

  return new Date(start.getTime() + (end.getTime() - start.getTime()) / 2);
}

/**
 * The calendar granularity a series is bucketed at, or `null` when it is not calendar-aligned.
 *
 * A series qualifies when every timestamp sits on a boundary of the unit, in UTC or in the viewer's
 * zone (`detectBucketCalendar`), AND consecutive timestamps are at least one bucket apart. The
 * second condition is what distinguishes granularity from coincidence: daily data confined to the
 * first of each month aligns to month starts, but its one-day gaps rule months out.
 *
 * A single timestamp has no gaps to measure, so alignment alone decides it.
 *
 * @param {Date[]} times Sorted ascending
 * @returns {ChartBucketInterval | null}
 */
export function detectBucketInterval(times) {
  if (!times?.length) return null;

  let min_gap_ms = Infinity;

  for (let i = 1; i < times.length; i++) {
    const gap = times[i].getTime() - times[i - 1].getTime();

    if (gap > 0 && gap < min_gap_ms) min_gap_ms = gap;
  }

  for (const { interval, min_span_ms } of BUCKET_UNITS) {
    if (min_gap_ms < min_span_ms) continue;
    if (isCalendarAligned(times, interval, "utc")) return interval;
    if (isCalendarAligned(times, interval, "local")) return interval;
  }

  return null;
}

/**
 * @param {Date[]} times
 * @param {ChartBucketInterval} interval
 * @param {ChartBucketCalendar} calendar
 * @returns {boolean}
 */
function isCalendarAligned(times, interval, calendar) {
  return times.every((time) => isAlignedToBucket(time, interval, calendar));
}

/**
 * The calendar a series' buckets were cut in. Tailglow's rollups start every bucket on a UTC
 * boundary; a caller that buckets by the viewer's days starts them on local midnights instead. The
 * two agree only where the viewer's offset is zero, so the timestamps alone tell them apart, and a
 * series on neither keeps UTC.
 *
 * @param {Date[]} times
 * @param {ChartBucketInterval | null} interval
 * @returns {ChartBucketCalendar}
 */
export function detectBucketCalendar(times, interval) {
  if (!interval || !times?.length || isCalendarAligned(times, interval, "utc")) return "utc";

  return isCalendarAligned(times, interval, "local") ? "local" : "utc";
}

/**
 * True when the UTC bucket holding `date` is the viewer's own as well: their offset is zero from
 * its start to its end (London in winter, a machine on UTC), so it is simply their day or month.
 *
 * @param {Date} date
 * @param {ChartBucketInterval} interval
 * @returns {boolean}
 */
export function isUtcBucketAlsoLocal(date, interval) {
  const start = floorToBucket(date, interval, "utc");

  return (
    floorToBucket(start, interval, "local").getTime() === start.getTime() &&
    bucketEndFor(start, interval, "local").getTime() ===
      bucketEndFor(start, interval, "utc").getTime()
  );
}

/**
 * Domain covering whole buckets: from the start of the bucket containing `start` to the end of the
 * bucket containing `end`.
 *
 * This replaces the half-step padding continuous mode needs. Padding exists so a mark centered on
 * the first/last timestamp is not clipped by the plot edge; bucket marks span their own bucket
 * instead, so the bucket boundaries already are the correct edges. Padding on top of them is what
 * produces dead plot area — half a bucket at each end, which is over two weeks for month data.
 *
 * @param {Date} start
 * @param {Date} end
 * @param {ChartBucketInterval} interval
 * @param {ChartBucketCalendar} [calendar]
 * @returns {[Date, Date]}
 */
export function bucketDomain(start, end, interval, calendar = "utc") {
  return [floorToBucket(start, interval, calendar), bucketEndFor(end, interval, calendar)];
}

/**
 * Widen a raw selection to the whole buckets it touches.
 *
 * A drag reports the instant the pointer was over, which lands inside a bucket rather than on one.
 * Every reader of that instant then disagrees about the bucket: a caller filtering rows with `t >=
 * start` drops one the drag partly covered, while `bucketDomain` keeps it — so the chart opens a
 * domain over a bucket that has no row, which draws as dead plot area, gets no axis tick, and
 * answers a hover with "n/a". Widening here is what stops the two readings from splitting.
 *
 * `end` comes back as the last instant INSIDE its bucket rather than the boundary after it, because
 * that is how the rest of this module already reads an upper bound: `bucketDomain` extends to the
 * end of the bucket CONTAINING `xMax`. A caller filtering `t <= end`, or handing the value straight
 * back as `xMax`, is then correct without converting anything.
 *
 * @param {Date} start
 * @param {Date} end
 * @param {ChartBucketInterval} interval
 * @param {Date | undefined} [exclusive_end] Right edge of a rendered bucket domain.
 * @param {ChartBucketCalendar} [calendar]
 * @returns {{ start: Date; end: Date }}
 */
export function snapSelectionToBuckets(start, end, interval, exclusive_end, calendar = "utc") {
  const [from, to] = start <= end ? [start, end] : [end, start];
  const last = exclusive_end ? new Date(Math.min(to.getTime(), exclusive_end.getTime() - 1)) : to;

  return {
    start: floorToBucket(from, interval, calendar),
    end: new Date(bucketEndFor(last, interval, calendar).getTime() - 1)
  };
}

/**
 * Index of the bucket containing `time`, or -1 when it falls outside every bucket.
 *
 * Hover resolution uses containment rather than nearest-neighbour-within-a-threshold. Buckets tile
 * the domain without gaps, so any position inside the plot lands in exactly one bucket and the
 * chart never has to interpolate an instant that no bucket represents.
 *
 * @param {Date[]} times Bucket starts, sorted ascending
 * @param {Date} time
 * @param {ChartBucketInterval} interval
 * @returns {number}
 */
export function bucketIndexAt(times, time, interval) {
  const target = time.getTime();

  for (let i = 0; i < times.length; i++) {
    const start = floorToBucket(times[i], interval).getTime();

    if (target < start) return -1;
    if (target < bucketEndFor(times[i], interval).getTime()) return i;
  }

  return -1;
}

/**
 * @typedef {"minute" | "hour" | "day" | "week" | "month" | "year"} BucketTickUnit
 *
 * @typedef {{ unit: BucketTickUnit; step: number }} BucketTickStride
 */

/**
 * Calendar steps a bucket axis can tick at, finest first. Each step divides its parent unit (sixty
 * minutes, twenty-four hours, twelve months), so the ticks land on the same clock and calendar
 * positions wherever the range happens to start.
 *
 * @type {BucketTickStride[]}
 */
const BUCKET_TICK_STRIDES = [
  { unit: "minute", step: 1 },
  { unit: "minute", step: 2 },
  { unit: "minute", step: 5 },
  { unit: "minute", step: 10 },
  { unit: "minute", step: 15 },
  { unit: "minute", step: 20 },
  { unit: "minute", step: 30 },
  { unit: "hour", step: 1 },
  { unit: "hour", step: 2 },
  { unit: "hour", step: 3 },
  { unit: "hour", step: 6 },
  { unit: "hour", step: 8 },
  { unit: "hour", step: 12 },
  { unit: "day", step: 1 },
  { unit: "day", step: 2 },
  { unit: "week", step: 1 },
  { unit: "week", step: 2 },
  { unit: "month", step: 1 },
  { unit: "month", step: 2 },
  { unit: "month", step: 3 },
  { unit: "month", step: 4 },
  { unit: "month", step: 6 },
  { unit: "year", step: 1 },
  { unit: "year", step: 2 },
  { unit: "year", step: 3 },
  { unit: "year", step: 5 },
  { unit: "year", step: 10 },
  { unit: "year", step: 20 },
  { unit: "year", step: 50 },
  { unit: "year", step: 100 }
];

/**
 * The LONGEST each unit can run: a DST day is 25 hours, a month 31 days, a leap year 366. The early
 * exits in `selectBucketTicks` measure against these so they only ever skip a stride that certainly
 * fails, and never one a shorter real month would have let through.
 */
const BUCKET_TICK_UNIT_MAX_MS = {
  minute: 60 * 1000,
  hour: 60 * 60 * 1000,
  day: 25 * 60 * 60 * 1000,
  week: (7 * 24 + 1) * 60 * 60 * 1000,
  month: 31 * 24 * 60 * 60 * 1000,
  year: 366 * 24 * 60 * 60 * 1000
};

/** Narrowest label an axis measures, matching the four-character floor on every width estimate. */
const BUCKET_TICK_MIN_LABEL_PX = 4 * X_CHAR_PX;

/**
 * The zone a bucket is read in. See `formatBucket` for why calendar dates ignore the toggle.
 *
 * @param {ChartBucketInterval} interval
 * @param {string} timezone Chart timezone toggle: `"utc"` or `"local"`
 * @param {ChartBucketCalendar} calendar
 * @returns {string}
 */
function resolveBucketZone(interval, timezone, calendar) {
  if (isCalendarDateInterval(interval)) return calendar;

  return timezone === "utc" ? "utc" : "local";
}

/**
 * Days from 1970-01-01 to the calendar date `date` shows in its own zone.
 *
 * @param {DateTime} date
 * @returns {number}
 */
function countDaysSinceEpoch(date) {
  const midnight = DateTime.utc(date.year, date.month, date.day).toMillis();

  return Math.round(midnight / (24 * 60 * 60 * 1000));
}

/**
 * Instants inside `[start, end)` that sit on a boundary of `stride`, read in `zone`.
 *
 * @param {BucketTickStride} stride
 * @param {Date} start
 * @param {Date} end
 * @param {string} zone
 * @returns {Date[]}
 */
function listStrideAnchors({ unit, step }, start, end, zone) {
  const from = DateTime.fromJSDate(start).setZone(zone);
  const end_ms = end.getTime();
  /** @type {DateTime[]} */
  const anchors = [];

  if (unit === "minute" || unit === "hour") {
    // Clock positions are SET inside each parent period rather than reached by adding durations, so
    // a DST day keeps its ticks on the same wall-clock times instead of sliding an hour.
    const parent_unit = unit === "minute" ? "hour" : "day";
    const per_parent = unit === "minute" ? 60 : 24;
    let parent = from.startOf(parent_unit);

    while (parent.toMillis() < end_ms) {
      for (let value = 0; value < per_parent; value += step) {
        anchors.push(
          unit === "minute" ? parent.set({ minute: value }) : parent.set({ hour: value })
        );
      }

      parent = unit === "minute" ? parent.plus({ hours: 1 }) : parent.plus({ days: 1 });
    }
  } else {
    // Counted from a fixed origin rather than from the range start, so moving the range never
    // changes which periods an every-other-day, every-quarter or every-five-years axis lands on.
    // Days and weeks count from the epoch, a Thursday; shifting by three puts each Monday, where
    // Luxon starts a week, on a multiple of seven.
    let period = from.startOf(unit);
    const days = unit === "day" || unit === "week" ? countDaysSinceEpoch(period) : 0;
    let index = period.year;

    if (unit === "day") index = days;
    else if (unit === "week") index = Math.floor((days + 3) / 7);
    else if (unit === "month") index = period.year * 12 + period.month - 1;

    period = period.plus({ [unit]: (step - (((index % step) + step) % step)) % step });
    while (period.toMillis() < end_ms) {
      anchors.push(period);
      period = period.plus({ [unit]: step });
    }
  }

  return anchors
    .map((anchor) => anchor.toJSDate())
    .filter((anchor) => anchor >= start && anchor.getTime() < end_ms);
}

/**
 * The first bucket starting at or after `instant`. An anchor inside a bucket (local midnight in a
 * half-hour zone lands mid-bucket) moves forward to the next start rather than back into the
 * previous day, so a date label still names the day it sits on.
 *
 * @param {Date} instant
 * @param {ChartBucketInterval} interval
 * @param {ChartBucketCalendar} calendar
 * @returns {Date}
 */
function ceilToBucket(instant, interval, calendar) {
  const start = floorToBucket(instant, interval, calendar);

  return start < instant ? bucketEndFor(instant, interval, calendar) : start;
}

/**
 * Label tokens for ticks spaced by `unit`: the unit itself, plus whatever coarser part the range
 * needs to tell two of them apart.
 *
 * @param {BucketTickUnit} unit
 * @param {{ spansMultipleDays: boolean; spansMultipleYears: boolean }} reach
 * @returns {string}
 */
function formatBucketTicksFor(unit, { spansMultipleDays, spansMultipleYears }) {
  if (unit === "minute") return spansMultipleDays ? "LLL d, h:mm a" : "h:mm a";
  if (unit === "hour") return spansMultipleDays ? "LLL d, h a" : "h a";
  if (unit === "day" || unit === "week") return spansMultipleYears ? "LLL d, yyyy" : "LLL d";
  if (unit === "month") return spansMultipleYears ? "LLL yyyy" : "LLL";

  return "yyyy";
}

/**
 * Which buckets get an axis tick, and the Luxon tokens their labels use.
 *
 * Ticks step through the DOMAIN on the calendar, never through the rows. The scale is linear in
 * time, so equal calendar steps are equal pixel steps. Thinning the rows by index only matched that
 * while every bucket had a row: a source that sent nothing for five days drew all its labels on top
 * of each other around the two stretches that had data. A tick can therefore name a bucket with no
 * row, which is right, because it labels a position rather than a reading.
 *
 * Every tick is still a real bucket start, so a label never sits between two columns and names
 * neither. The finest stride whose labels fit wins: at most `maxTicks` of them, each centered label
 * inside the chart, and neighbours a clear gap apart. The chart is the plot plus `edgeSpacePx`, the
 * padding outside it on each side, and `measure` gives a label's width. A label that would run past
 * the chart is dropped rather than re-anchored, since sliding it inward moves it off its bucket.
 *
 * @param {{
 *   domain: Date[];
 *   interval: ChartBucketInterval;
 *   timezone: string;
 *   calendar?: ChartBucketCalendar;
 *   width: number;
 *   xAt: (time: Date) => number;
 *   maxTicks: number;
 *   edgeSpacePx?: { left: number; right: number };
 *   measure?: (text: string) => number;
 * }} options
 * @returns {{ ticks: Date[]; format: string }}
 */
export function selectBucketTicks({
  domain,
  interval,
  timezone,
  calendar = "utc",
  width,
  xAt,
  maxTicks,
  edgeSpacePx = { left: 0, right: 0 },
  measure = (text) => text.length * X_CHAR_PX
}) {
  const [start, end] = domain;

  if (!start || !end || end <= start || width <= 0) return { ticks: [], format: "" };

  const zone = resolveBucketZone(interval, timezone, calendar);
  const span_ms = end.getTime() - start.getTime();
  const first = DateTime.fromJSDate(start).setZone(zone);
  const last = DateTime.fromJSDate(new Date(end.getTime() - 1)).setZone(zone);
  const reach = {
    spansMultipleDays: !first.hasSame(last, "day"),
    spansMultipleYears: !first.hasSame(last, "year")
  };

  const strides = BUCKET_TICK_STRIDES.slice(
    BUCKET_TICK_STRIDES.findIndex((stride) => stride.unit === interval)
  );

  /** @type {{ ticks: Date[]; format: string } | null} */
  let coarsest = null;

  for (const stride of strides) {
    // Calendar arithmetic is the expensive part, and the chart recomputes this on every frame of a
    // brush drag, so strides that cannot fit are skipped before generating any: a step shorter than
    // the narrowest label, or too many ticks to come under the cap. The margin of four covers a
    // label dropped at each edge, a DST day's extra hour, and a last tick rounding past the end.
    const stride_ms = stride.step * BUCKET_TICK_UNIT_MAX_MS[stride.unit];

    if (Math.floor(span_ms / stride_ms) > maxTicks + 4) continue;
    if ((stride_ms / span_ms) * width < BUCKET_TICK_MIN_LABEL_PX + X_LABEL_GAP_PX) continue;

    const format = formatBucketTicksFor(stride.unit, reach);
    /** @type {Map<number, Date>} */
    const buckets = new Map();

    for (const anchor of listStrideAnchors(stride, start, end, zone)) {
      const bucket = ceilToBucket(anchor, interval, calendar);

      if (bucket < end) buckets.set(bucket.getTime(), bucket);
    }

    const candidates = Array.from(buckets.values(), (tick) => {
      const text = formatBucket(tick, interval, format, timezone, calendar);

      return { tick, x: xAt(tick), chars: text.length, px: measure(text) };
    });

    // The spacing test keeps the per-character estimate, so how many ticks fit is unchanged; the
    // measured widths decide only whether an edge label fits.
    const label_px =
      candidates.reduce((widest, candidate) => Math.max(widest, candidate.chars), 4) * X_CHAR_PX;

    const placed = candidates.filter(
      ({ x, px }) => x - px / 2 >= -edgeSpacePx.left && x + px / 2 <= width + edgeSpacePx.right
    );

    if (!placed.length) continue;

    const ticks = placed.map(({ tick }) => tick);

    coarsest = { ticks, format };

    if (placed.length > maxTicks) continue;

    let pitch = Infinity;

    for (let index = 1; index < placed.length; index++) {
      pitch = Math.min(pitch, placed[index].x - placed[index - 1].x);
    }

    if (pitch >= label_px + X_LABEL_GAP_PX) return { ticks, format };
  }

  return coarsest ?? { ticks: [], format: "" };
}

/**
 * Luxon format tokens for the tooltip heading. Always fully qualified — a tooltip is read on its
 * own, without neighbouring labels to supply the year.
 *
 * @param {ChartBucketInterval} interval
 * @returns {string}
 */
export function bucketTooltipFormat(interval) {
  if (interval === "month") return "LLLL yyyy";
  if (interval === "week") return "'Week of' LLL d, yyyy";
  if (interval === "day") return "LLL d, yyyy";
  if (interval === "hour") return "LLL d, yyyy, h a";

  return "LLL d, yyyy, h:mm a";
}

/**
 * Render a bucket start with `tokens`.
 *
 * Day, week and month buckets are calendar dates, so they are rendered in the calendar they were
 * cut in whatever the toggle says: a UTC day shown in a behind-UTC zone rolls back a day, and a
 * Tokyo day shown in UTC does too. Hour and minute buckets are instants, so they follow the
 * toggle.
 *
 * @param {Date} date
 * @param {ChartBucketInterval} interval
 * @param {string} tokens Luxon format tokens
 * @param {string} timezone Chart timezone toggle: `"utc"` or `"local"`
 * @param {ChartBucketCalendar} [calendar]
 * @returns {string}
 */
export function formatBucket(date, interval, tokens, timezone, calendar = "utc") {
  const zone = resolveBucketZone(interval, timezone, calendar);

  return DateTime.fromJSDate(date).setZone(zone).toFormat(tokens);
}

/**
 * The date a chart showing one frame of its series (a radial, a stat, a gauge) names that frame by:
 * the bucket's tooltip heading, or a plain date when the series is a set of instants.
 *
 * @param {Date} date
 * @param {ChartBucketInterval | null} interval
 * @param {string} timezone Chart timezone toggle: `"utc"` or `"local"`
 * @param {ChartBucketCalendar} [calendar]
 * @returns {string}
 */
export function formatFrameDate(date, interval, timezone, calendar = "utc") {
  if (!interval) {
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  return formatBucket(date, interval, bucketTooltipFormat(interval), timezone, calendar);
}

/**
 * @param {Date[]} times
 * @param {ChartBucketInterval | null | undefined} declared
 * @param {boolean} [downsampled]
 * @returns {ChartBucketInterval | null}
 */
export function resolveBucketInterval(times, declared, downsampled = false) {
  if (downsampled) return null;

  return declared === undefined ? detectBucketInterval(times) : declared;
}
