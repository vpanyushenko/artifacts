import { getColor } from "../../utils/colors.js";
import { bucketEndFor, detectBucketInterval } from "./buckets.js";
import { classifyUptimePriority } from "./uptimeRules.js";

/**
 * Folds coincident series by rule severity, preserving empty buckets and their real time spans.
 *
 * @param {import("./chart.d.ts").ChartBrushUptimeBand} band
 */
export function buildUptimeBrushBuckets(band) {
  const rules = band.rules ?? [];
  /** @type {Map<number, typeof band.data>} */
  const groups = new Map();

  for (const point of band.data) {
    const time = point.x.getTime();

    if (!Number.isFinite(time)) continue;

    const members = groups.get(time) ?? [];

    members.push(point);
    groups.set(time, members);
  }

  const times = [...groups.keys()].sort((left, right) => left - right);
  const interval = band.interval ?? detectBucketInterval(times.map((time) => new Date(time)));
  const buckets = times.map((time, index) => {
    const start = new Date(time);
    const next = times[index + 1];
    const previous_span = index ? time - times[index - 1] : 0;
    const end = interval ? bucketEndFor(start, interval) : new Date(next ?? time + previous_span);
    const values = (groups.get(time) ?? []).flatMap((point) =>
      !point.empty && point.y !== null && Number.isFinite(point.y) ? [point.y] : []
    );

    let priority = rules.length;

    for (const value of values) priority = Math.min(priority, classifyUptimePriority(value, rules));

    const value = values.length ? values.reduce((sum, item) => sum + item, 0) / values.length : 0;

    return {
      start,
      end,
      empty: values.length === 0,
      value,
      priority,
      color:
        !values.length || (rules.length && priority === rules.length)
          ? "gray"
          : getColor(rules.length ? rules[priority].color : (band.color ?? "green")),
      opacity: 0.9
    };
  });

  const max_value = Math.max(1, ...buckets.map((bucket) => bucket.value));

  return buckets.map((bucket) => {
    let opacity = 0.15 + (Math.max(0, bucket.value) / max_value) * 0.75;

    if (bucket.empty) opacity = 0.35;
    else if (rules.length) opacity = 0.9;

    return { ...bucket, opacity };
  });
}
