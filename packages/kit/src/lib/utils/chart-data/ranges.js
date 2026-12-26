import { DateTime } from "luxon";
import { resolveDisplayInterval } from "../../ui/chart/projection.js";

/**
 * Stable query identity, independent of object property insertion order. @param {any} value
 *
 * @returns {string}
 */
export function chartCacheKey(value) {
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map(chartCacheKey).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .filter((key) => value[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${chartCacheKey(value[key])}`)
      .join(",")}}`;
  }

  return JSON.stringify(value) ?? "null";
}

/**
 * The request a query asks for: its interval the display floor, until an adapter resolves it to
 * another, a week among them.
 *
 * @param {import("./types.js").ChartQuery} query
 * @param {number} now
 * @returns {import("./types.js").ChartRequest}
 */
export function resolveChartQuery(query, now) {
  const range = query.range;
  let startAt = query.startAt;
  let endAt = query.endAt;

  if (range && "startAt" in range) ({ startAt, endAt } = range);
  if (range && "last" in range) {
    const match = /^(\d+)(m|h|d)$/.exec(range.last);

    if (!match) throw new RangeError("Use a relative chart range such as 1h, 7d, or 30d.");

    const units = { m: 60_000, h: 3_600_000, d: 86_400_000 };

    endAt = new Date(now);
    startAt = new Date(now - Number(match[1]) * units[/** @type {"m" | "h" | "d"} */ (match[2])]);
  }

  if (
    !startAt ||
    !endAt ||
    !Number.isFinite(Number(startAt)) ||
    !Number.isFinite(Number(endAt)) ||
    Number(endAt) <= Number(startAt)
  )
    throw new RangeError("A chart query needs a finite, increasing time range.");

  return {
    params: query.params ?? {},
    startAt: new Date(Number(startAt)),
    endAt: new Date(Number(endAt)),
    opaque: query.opaque,
    rolling: query.rolling ?? (range && "last" in range ? range.last : undefined),
    interval: resolveDisplayInterval({ start: startAt, end: endAt, requested: query.interval })
  };
}

/**
 * Resolve the existing Tailglow range presets; project-dependent ranges stay server-owned.
 *
 * @param {URLSearchParams} search @param {number} now
 * @returns {import("./types.js").ChartRange | undefined}
 */
export function resolveTailglowRange(search, now) {
  const start = search.get("start_at"),
    end = search.get("end_at");

  if (start && end) return { startAt: new Date(start), endAt: new Date(end) };

  const preset = search.get("time_range");
  const date = DateTime.fromMillis(now, { zone: search.get("timezone") || "UTC" });

  if (!date.isValid) throw new RangeError("Invalid chart timezone.");

  const rolling = /^last_(\d+)_(hours|days)$/.exec(preset ?? "");

  if (rolling)
    return {
      startAt: date.minus({ [rolling[2]]: Number(rolling[1]) }).toJSDate(),
      endAt: date.toJSDate()
    };
  if (preset === "last_hour")
    return { startAt: date.minus({ hours: 1 }).toJSDate(), endAt: date.toJSDate() };

  const forward = /^next_(\d+)_days$/.exec(preset ?? "");

  if (forward)
    return {
      startAt: date.minus({ days: Number(forward[1]) }).toJSDate(),
      endAt: date.plus({ days: Number(forward[1]) }).toJSDate()
    };

  const calendar = /^(this|last)_(week|month|quarter|year)$/.exec(preset ?? "");

  if (preset === "today" || preset === "yesterday" || calendar) {
    const unit = /** @type {"day" | "week" | "month" | "quarter" | "year"} */ (
      calendar?.[2] ?? "day"
    );

    const base =
      preset === "yesterday" || calendar?.[1] === "last" ? date.minus({ [unit]: 1 }) : date;

    return { startAt: base.startOf(unit).toJSDate(), endAt: base.endOf(unit).toJSDate() };
  }

  return undefined;
}
