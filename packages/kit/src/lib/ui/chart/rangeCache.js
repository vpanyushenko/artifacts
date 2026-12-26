import { bucketEndFor, floorToBucket, isBucketInterval } from "./buckets.js";

/**
 * @typedef {{
 *   key: string;
 *   interval: import("./chart.d.ts").ChartBucketInterval | null;
 *   startAt: Date;
 *   endAt: Date;
 * }} ChartRangeRequest
 */
/**
 * @template T
 * @typedef {ChartRangeRequest & { id: number; data: T; fetchedAt: number; expiresAt: number }} ChartRangeSnapshot
 */
/**
 * @template T
 * @typedef {ChartRangeRequest & {
 *   data: T;
 *   fetchedAt: number;
 *   expiresAt: number;
 *   entryIds: number[];
 * }} ChartRangeHit
 */

/**
 * A bounded, instance-owned memory cache. End dates are exclusive. New responses replace overlap
 * while preserving unaffected coverage and its original expiry. The caller owns query identity,
 * fetching, cancellation, and freshness. Nothing persists or reaggregates between intervals.
 *
 * `merge` assembles data from ordered, non-overlapping parts. It must read only the coverage of
 * each part: its payload may also contain replaced buckets outside those bounds. Without this
 * adapter, get can return only a single covering part, with the original payload by reference.
 *
 * @template T
 * @param {{
 *   maxEntries?: number;
 *   ttl?: number;
 *   now?: () => number;
 *   merge?: (parts: ChartRangeSnapshot<T>[]) => T;
 * }} [options]
 */
export function createChartRangeCache({
  maxEntries = 20,
  ttl = 30_000,
  now = Date.now,
  merge
} = {}) {
  if (!Number.isInteger(maxEntries) || maxEntries < 1)
    throw new RangeError("maxEntries must be a positive integer.");
  if (!Number.isFinite(ttl) || ttl < 0)
    throw new RangeError("ttl must be a finite, non-negative duration.");

  /** @type {(ChartRangeSnapshot<T> & { accessed: number })[]} */
  let entries = [];
  let sequence = 0;
  let access = 0;
  let hits = 0;
  let misses = 0;

  /** @param {ChartRangeRequest} range */
  function validate(range) {
    if (
      !range.key ||
      !Number.isFinite(Number(range.startAt)) ||
      !Number.isFinite(Number(range.endAt)) ||
      Number(range.endAt) <= Number(range.startAt)
    )
      throw new RangeError(
        "A cache request needs a query key and a finite, increasing time range."
      );
    if (range.interval !== null && !isBucketInterval(range.interval))
      throw new RangeError("Unsupported chart bucket interval.");
  }

  /** @param {ChartRangeSnapshot<T>} entry */
  function snapshot(entry) {
    return {
      id: entry.id,
      key: entry.key,
      interval: entry.interval,
      startAt: new Date(Number(entry.startAt)),
      endAt: new Date(Number(entry.endAt)),
      data: entry.data,
      fetchedAt: entry.fetchedAt,
      expiresAt: entry.expiresAt
    };
  }

  /** @param {ChartRangeRequest} range */
  function boundaries(range) {
    return {
      start: range.interval
        ? Number(floorToBucket(range.startAt, range.interval))
        : Number(range.startAt),
      end: range.interval
        ? Number(bucketEndFor(new Date(Number(range.endAt) - 1), range.interval))
        : Number(range.endAt)
    };
  }

  return {
    /** @param {ChartRangeRequest} request @returns {ChartRangeHit<T> | undefined} */
    get(request) {
      validate(request);

      const { start, end } = boundaries(request);
      const time = now();
      const candidates = entries
        .filter(
          (entry) =>
            entry.key === request.key &&
            entry.interval === request.interval &&
            entry.expiresAt > time
        )
        .sort((a, b) => Number(a.startAt) - Number(b.startAt));

      const covering = candidates.find(
        (entry) => Number(entry.startAt) <= start && Number(entry.endAt) >= end
      );

      /** @type {typeof entries} */
      const used = [];
      let cursor = start;

      if (covering) {
        used.push(covering);
        cursor = end;
      } else if (merge) {
        for (const entry of candidates) {
          if (Number(entry.endAt) <= cursor) continue;
          if (Number(entry.startAt) > cursor) break;

          used.push(entry);
          cursor = Number(entry.endAt);

          if (cursor >= end) break;
        }
      }

      if (cursor < end) {
        misses++;
        return undefined;
      }

      const parts = used.map((entry) => ({
        ...snapshot(entry),
        startAt: new Date(Math.max(start, Number(entry.startAt))),
        endAt: new Date(Math.min(end, Number(entry.endAt)))
      }));

      const data = merge ? merge(parts) : used[0].data;

      hits++;
      for (const entry of used) entry.accessed = ++access;
      return {
        key: request.key,
        interval: request.interval,
        startAt: new Date(merge ? start : Number(used[0].startAt)),
        endAt: new Date(merge ? end : Number(used[0].endAt)),
        data,
        fetchedAt: Math.min(...used.map((entry) => entry.fetchedAt)),
        expiresAt: Math.min(...used.map((entry) => entry.expiresAt)),
        entryIds: used.map((entry) => entry.id)
      };
    },

    /**
     * Coverage describes the actual response, including complete edge buckets. Data stays by
     * reference; treat it as immutable. Replaced coverage is removed permanently, so an older value
     * cannot return after its replacement expires or is evicted. Partially refreshed edge buckets
     * invalidate the whole old bucket; they cannot serve as complete cached buckets.
     *
     * @param {ChartRangeRequest & { data: T; ttl?: number }} response
     */
    set(response) {
      validate(response);

      const duration = response.ttl ?? ttl;

      if (!Number.isFinite(duration) || duration < 0)
        throw new RangeError("ttl must be a finite, non-negative duration.");

      const time = now();
      const { start, end } = boundaries(response);

      entries = entries.flatMap((entry) => {
        if (entry.expiresAt <= time) return [];
        if (
          entry.key !== response.key ||
          entry.interval !== response.interval ||
          Number(entry.endAt) <= start ||
          Number(entry.startAt) >= end
        )
          return [entry];

        const remainder = [];

        if (Number(entry.startAt) < start)
          remainder.push({ ...entry, id: ++sequence, endAt: new Date(start) });
        if (Number(entry.endAt) > end)
          remainder.push({ ...entry, id: ++sequence, startAt: new Date(end) });

        return remainder;
      });

      const entry = {
        id: ++sequence,
        key: response.key,
        interval: response.interval,
        startAt: new Date(Number(response.startAt)),
        endAt: new Date(Number(response.endAt)),
        data: response.data,
        fetchedAt: time,
        expiresAt: time + duration,
        accessed: ++access
      };

      entries.unshift(entry);
      while (entries.length > maxEntries) {
        const oldest = entries.reduce((oldest, one) =>
          one.accessed < oldest.accessed ? one : oldest
        );

        entries = entries.filter((one) => one !== oldest);
      }

      return snapshot(entry);
    },

    /** Removes all coverage, or only the named query. @param {string} [key] */
    clear(key) {
      entries = key === undefined ? [] : entries.filter((entry) => entry.key !== key);
    },

    /** Coverage metadata includes expired entries until the next write or clear. */
    get entries() {
      const time = now();

      return entries.map((entry) => {
        const { data, ...metadata } = snapshot(entry);

        return { ...metadata, stale: entry.expiresAt <= time };
      });
    },
    get stats() {
      return { hits, misses };
    }
  };
}
