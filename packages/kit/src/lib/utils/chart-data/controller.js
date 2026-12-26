import { bucketEndFor, floorToBucket, isBucketInterval } from "../../ui/chart/buckets.js";
import { chartCacheKey, resolveChartQuery } from "./ranges.js";

/** @returns {DOMException} */
function createAbortError() {
  return new DOMException("Chart request cancelled", "AbortError");
}

/** @param {Date} value @param {import("./types.js").ChartRequest["interval"]} interval */
function ceilBucketTimestamp(value, interval) {
  const floor = floorToBucket(value, interval);

  return Number(floor) === Number(value) ? Number(value) : Number(bucketEndFor(floor, interval));
}

/**
 * Keeps finalized buckets until idle eviction, and revalidates mutable coverage independently. The
 * adapter owns request alignment and whether data can be combined across different windows.
 *
 * @template Raw, T
 * @param {import("./types.js").ChartDataSourceOptions<Raw, T>} options
 */
export function createChartDataController({
  id = "chart",
  fetchRange,
  adapter,
  cache = {},
  now = Date.now
}) {
  const settings = cache === false ? {} : cache;
  const duration = settings.duration ?? 15 * 60_000;
  const max_entries = settings.maxEntries ?? 100;

  if (
    !Number.isFinite(duration) ||
    duration < 0 ||
    !Number.isInteger(max_entries) ||
    max_entries < 1
  )
    throw new RangeError(
      "Chart cache duration must be non-negative and maxEntries must be a positive integer."
    );

  /** @typedef {import("./types.js").ChartRequest} Request */
  /** @typedef {import("./types.js").ChartCacheEntry<T> & { request_order: number }} Entry */
  /** @typedef {import("./types.js").ChartReadOptions} ReadOptions */
  /** @typedef {{ start: number; end: number; interval: Request["interval"] }} WriteRange */
  /**
   * @typedef {{
   *   controller: AbortController;
   *   consumers: Set<symbol>;
   *   settled: boolean;
   *   key: string;
   *   request: Request;
   *   request_order: number;
   *   superseded: WriteRange[];
   *   exact_superseded: boolean;
   *   promise: Promise<import("./types.js").ChartDataResult<T>>;
   * }} Job
   */
  /** @type {Entry[]} */
  let entries = [];
  let sequence = 0;
  let epoch = 0;
  let order = 0;
  let request_order = 0;
  let disposed = false;
  const stats = { hits: 0, misses: 0, requests: 0 };
  /** @type {Set<(event: import("./types.js").ChartDataEvent) => void>} */
  const listeners = new Set();
  /** @type {Map<string, Job>} */
  const pending = new Map();
  /** @type {Map<string, { request: Request; fetched_at: number; request_order: number }>} */
  const rolling_reads = new Map();

  /** @param {import("./types.js").ChartDataEvent} event */
  function emit(event) {
    for (const listener of listeners) listener(event);
  }

  function prune() {
    const time = now();

    entries = entries.filter((entry) => time - entry.accessedAt < duration);
  }

  /** @param {import("./types.js").ChartRange} range */
  function validateRange(range) {
    if (
      !(range.startAt instanceof Date) ||
      !(range.endAt instanceof Date) ||
      !Number.isFinite(Number(range.startAt)) ||
      !Number.isFinite(Number(range.endAt)) ||
      Number(range.endAt) <= Number(range.startAt)
    )
      throw new RangeError("The chart adapter returned invalid coverage.");
  }

  /** @param {Request} request */
  function getRequestBounds(request) {
    const range = request.opaque ? request : (adapter.bounds?.(request) ?? request);

    validateRange(range);
    return { startAt: new Date(Number(range.startAt)), endAt: new Date(Number(range.endAt)) };
  }

  /** @param {import("./types.js").ChartQuery} query */
  function prepare(query) {
    const request = { ...resolveChartQuery(query, now()), opaque: query.opaque === true };

    if (adapter.resolveInterval) request.interval = adapter.resolveInterval(query, request);
    if (!isBucketInterval(request.interval))
      throw new RangeError("Unsupported chart bucket interval.");

    return request;
  }

  /** @param {Request} request */
  function createCacheKey(request) {
    return chartCacheKey([id, settings.key, adapter.version, request.params, request.opaque]);
  }

  /** @param {Entry} entry @param {ReadOptions} options */
  function isEntryFresh(entry, options) {
    return !options.refresh && now() - entry.fetchedAt < (options.freshFor ?? 60_000);
  }

  /** @param {ReadOptions} options */
  function validateOptions(options) {
    if (
      options.freshFor !== undefined &&
      (!Number.isFinite(options.freshFor) || options.freshFor < 0)
    )
      throw new RangeError("Chart freshness must be a finite non-negative duration.");
  }

  /** @param {Entry} entry @param {Request} request */
  function isSameQuery(entry, request) {
    return (
      entry.queryStart === Number(request.startAt) &&
      entry.queryEnd === Number(request.endAt) &&
      entry.queryInterval === request.interval
    );
  }

  /** @param {Request} request @param {ReadOptions} options */
  function planRequest(request, options) {
    prune();

    const key = createCacheKey(request);
    const reusable = !request.opaque && adapter.canReuse?.(request) === true;
    const range = getRequestBounds(request);
    const candidates =
      cache === false || options.force ? [] : entries.filter((entry) => entry.key === key);

    // An exact response can also remember a server-coarsened interval without making that
    // coarser data eligible for an unrelated request that asks for finer buckets.
    const exact = candidates
      .filter((entry) => isSameQuery(entry, request))
      .sort((a, b) => b.request_order - a.request_order || b.order - a.order);

    for (const entry of exact) {
      if (request.opaque) {
        if (!isEntryFresh(entry, options)) continue;

        const actual = {
          ...request,
          interval: entry.interval,
          startAt: entry.startAt,
          endAt: entry.endAt
        };

        return {
          key,
          reusable,
          request: actual,
          range: getRequestBounds(actual),
          parts: [entry],
          missing: []
        };
      }

      const actual = { ...request, interval: entry.interval };
      const actual_range = getRequestBounds(actual);

      if (
        Number(entry.startAt) > Number(actual_range.startAt) ||
        Number(entry.endAt) < Number(actual_range.endAt)
      )
        continue;

      const final_end = entry.completeThrough
        ? Number(floorToBucket(entry.completeThrough, entry.interval))
        : -Infinity;

      if (
        !isEntryFresh(entry, options) &&
        (adapter.hasMutableHistory || final_end < Number(actual_range.endAt))
      )
        continue;

      return {
        key,
        reusable,
        request: actual,
        range: actual_range,
        parts: [{ ...entry, ...actual_range }],
        missing: []
      };
    }

    if (reusable) {
      const containing = candidates
        .filter(
          (entry) =>
            entry.reusable &&
            entry.stitchable === false &&
            entry.interval === request.interval &&
            Number(entry.startAt) <= Number(range.startAt) &&
            Number(entry.endAt) >= Number(range.endAt)
        )
        .sort((a, b) => b.request_order - a.request_order || b.order - a.order);

      for (const entry of containing) {
        const final_end = entry.completeThrough
          ? Number(floorToBucket(entry.completeThrough, entry.interval))
          : -Infinity;

        if (
          !isEntryFresh(entry, options) &&
          (adapter.hasMutableHistory || final_end < Number(range.endAt))
        )
          continue;

        return { key, reusable, request, range, parts: [{ ...entry, ...range }], missing: [] };
      }
    }

    /** @type {Entry[]} */
    const parts = [];
    /** @type {import("./types.js").ChartRange[]} */
    const missing = [];
    let cursor = Number(range.startAt);
    const end = Number(range.endAt);

    if (reusable) {
      const matching = candidates
        .filter(
          (entry) =>
            entry.reusable && entry.stitchable !== false && entry.interval === request.interval
        )
        .sort((a, b) => Number(a.startAt) - Number(b.startAt) || b.order - a.order);

      for (const entry of matching) {
        let left = Math.max(Number(range.startAt), Number(entry.startAt));
        let right = Math.min(end, Number(entry.endAt));

        if (!isEntryFresh(entry, options)) {
          right =
            entry.completeThrough && !adapter.hasMutableHistory
              ? Math.min(right, Number(floorToBucket(entry.completeThrough, entry.interval)))
              : Number(entry.startAt);
        }

        // Adjacent snapshots must never divide one bucket between two source responses.
        if (left > Number(range.startAt))
          left = ceilBucketTimestamp(new Date(left), entry.interval);
        if (right < end) right = Number(floorToBucket(new Date(right), entry.interval));
        if (right <= cursor || left >= end || right <= left) continue;
        if (left > cursor) missing.push({ startAt: new Date(cursor), endAt: new Date(left) });

        left = Math.max(cursor, left);
        parts.push({ ...entry, startAt: new Date(left), endAt: new Date(right) });
        cursor = right;

        if (cursor >= end) break;
      }
    }

    if (parts.length > 1 && adapter.canMerge?.(parts, request) === false)
      return { key, reusable, request, range, parts: [], missing: [range] };
    if (cursor < end) missing.push({ startAt: new Date(cursor), endAt: new Date(end) });

    return { key, reusable, request, range, parts, missing };
  }

  /** @param {Request} request */
  function createRollingKey(request) {
    return chartCacheKey([createCacheKey(request), request.interval, request.rolling]);
  }

  /** @param {Request} request @param {ReadOptions} options */
  function planRead(request, options) {
    if (request.rolling && cache !== false && !options.force && !options.refresh) {
      const anchor = rolling_reads.get(createRollingKey(request));
      const age = anchor ? now() - anchor.fetched_at : Infinity;

      if (anchor && age >= 0 && age < Math.min(duration, options.freshFor ?? 60_000)) {
        // A fresh rolling read keeps its actual as-of window; it never invents newer coverage.
        const previous = planRequest(anchor.request, options);

        if (!previous.missing.length) return previous;
      }
    }

    return planRequest(request, options);
  }

  /** @param {Request} request @param {number} request_order */
  function rememberRollingRead(request, request_order) {
    if (!request.rolling || cache === false) return;

    const key = createRollingKey(request);

    if ((rolling_reads.get(key)?.request_order ?? -1) > request_order) return;

    rolling_reads.delete(key);
    rolling_reads.set(key, { request, request_order, fetched_at: now() });
    while (rolling_reads.size > max_entries)
      rolling_reads.delete(/** @type {string} */ (rolling_reads.keys().next().value));
  }

  /** @param {Entry[]} parts */
  function touch(parts) {
    const ids = new Set(parts.map((part) => part.id));
    const time = now();

    for (const entry of entries) {
      if (!ids.has(entry.id)) continue;

      entry.accessedAt = time;
      entry.order = ++order;
    }
  }

  /** @param {Entry[]} parts */
  function getCompleteThrough(parts) {
    if (parts.length === 1)
      return parts[0].completeThrough ? new Date(Number(parts[0].completeThrough)) : null;

    let cursor = Number(parts[0].startAt);
    /** @type {number | null} */
    let through = null;

    for (let index = 0; index < parts.length; index++) {
      const part = parts[index];

      if (Number(part.startAt) > cursor || !part.completeThrough) break;

      through =
        index === parts.length - 1
          ? Number(part.completeThrough)
          : Math.min(Number(part.endAt), Number(part.completeThrough));

      cursor = Math.min(Number(part.endAt), through);

      if (cursor < Number(part.endAt)) break;
    }

    return through === null ? null : new Date(through);
  }

  /** @param {Entry[]} parts @param {Request} request @param {boolean} fromCache */
  function createResult(parts, request, fromCache) {
    const data = adapter.merge(parts, request);

    return {
      data,
      rows: adapter.rows?.(data, request.params) ?? [],
      interval: request.interval,
      startAt: new Date(Number(request.startAt)),
      endAt: new Date(Number(request.endAt)),
      completeThrough: getCompleteThrough(parts),
      reusable: parts.every((part) => part.reusable),
      stitchable: parts.every((part) => part.stitchable !== false),
      fromCache
    };
  }

  /**
   * @param {Raw} raw @param {Request} requested @param {Request} original @param {string} key
   * @param {boolean} reusable @param {number} request_order
   */
  function normalize(raw, requested, original, key, reusable, request_order) {
    const snapshot = adapter.normalize(raw, requested);

    validateRange(snapshot);

    if (
      !isBucketInterval(snapshot.interval) ||
      typeof snapshot.reusable !== "boolean" ||
      (snapshot.completeThrough !== null &&
        (!(snapshot.completeThrough instanceof Date) ||
          !Number.isFinite(Number(snapshot.completeThrough))))
    )
      throw new RangeError("The chart adapter returned invalid interval or completeness metadata.");

    const time = now();

    return {
      ...snapshot,
      startAt: new Date(Number(snapshot.startAt)),
      endAt: new Date(Number(snapshot.endAt)),
      completeThrough: snapshot.completeThrough ? new Date(Number(snapshot.completeThrough)) : null,
      reusable: reusable && snapshot.reusable,
      stitchable: snapshot.stitchable !== false,
      request_order,
      id: ++sequence,
      key,
      fetchedAt: time,
      accessedAt: time,
      order: ++order,
      queryStart: Number(original.startAt),
      queryEnd: Number(original.endAt),
      queryInterval: original.interval
    };
  }

  /**
   * @param {Entry[]} parts @param {import("./types.js").ChartRange} range @param
   *   {import("./types.js").ChartRequest["interval"]} interval
   */
  function coverRange(parts, range, interval) {
    const sorted = [...parts].sort((a, b) => Number(a.startAt) - Number(b.startAt));
    /** @type {Entry[]} */
    const covered = [];
    let cursor = Number(range.startAt);

    for (const part of sorted) {
      if (part.interval !== interval)
        throw new Error("The source returned incompatible chart intervals.");
      if (Number(part.endAt) <= cursor || Number(part.startAt) >= Number(range.endAt)) continue;
      if (Number(part.startAt) > cursor) break;

      const end = Math.min(Number(part.endAt), Number(range.endAt));

      covered.push({ ...part, startAt: new Date(cursor), endAt: new Date(end) });
      cursor = end;

      if (cursor >= Number(range.endAt)) return covered;
    }

    throw new Error("The source returned incomplete coverage for the requested range.");
  }

  /** @param {Entry[]} current @param {Entry} snapshot @returns {Entry[]} */
  function replaceSections(current, snapshot) {
    const retained = current.flatMap((old) => {
      if (old.key !== snapshot.key) return [old];
      if (!old.reusable || !snapshot.reusable) {
        const same =
          old.queryStart === snapshot.queryStart &&
          old.queryEnd === snapshot.queryEnd &&
          old.queryInterval === snapshot.queryInterval;

        return same ? [] : [old];
      }

      if (
        old.interval !== snapshot.interval ||
        Number(old.endAt) <= Number(snapshot.startAt) ||
        Number(old.startAt) >= Number(snapshot.endAt)
      )
        return [old];

      const left = Number(floorToBucket(snapshot.startAt, snapshot.interval));
      const right = ceilBucketTimestamp(snapshot.endAt, snapshot.interval);

      return [
        ...(Number(old.startAt) < left ? [{ ...old, id: ++sequence, endAt: new Date(left) }] : []),
        ...(Number(old.endAt) > right ? [{ ...old, id: ++sequence, startAt: new Date(right) }] : [])
      ];
    });

    return [...retained, snapshot];
  }

  /** @param {Entry} snapshot @param {WriteRange[]} overwritten @returns {Entry[]} */
  function getSurvivingSections(snapshot, overwritten) {
    let sections = [snapshot];

    for (const range of overwritten) {
      if (range.interval !== snapshot.interval) continue;

      sections = sections.flatMap((part) => {
        if (Number(part.endAt) <= range.start || Number(part.startAt) >= range.end) return [part];

        return [
          ...(Number(part.startAt) < range.start
            ? [{ ...part, id: ++sequence, endAt: new Date(range.start) }]
            : []),
          ...(Number(part.endAt) > range.end
            ? [{ ...part, id: ++sequence, startAt: new Date(range.end) }]
            : [])
        ];
      });
    }

    return sections;
  }

  /** @param {Job} job @param {Entry} snapshot */
  function rememberNewerWrite(job, snapshot) {
    if (isSameQuery(snapshot, job.request)) job.exact_superseded = true;

    const interval = snapshot.interval;
    let start = Number(floorToBucket(snapshot.startAt, interval));
    let end = ceilBucketTimestamp(snapshot.endAt, interval);

    job.superseded = job.superseded.filter((range) => {
      if (range.interval !== interval || range.end < start || range.start > end) return true;

      start = Math.min(start, range.start);
      end = Math.max(end, range.end);
      return false;
    });

    job.superseded.push({ interval, start, end });
  }

  /** @param {Entry[]} snapshots @param {Job} job */
  function storeSnapshots(snapshots, job) {
    if (cache === false) return;

    for (const snapshot of snapshots) {
      let surviving = [snapshot];

      if (snapshot.reusable) surviving = getSurvivingSections(snapshot, job.superseded);
      else if (job.exact_superseded) surviving = [];

      for (const part of surviving) entries = replaceSections(entries, part);
      // Remember overwritten coverage on older pending jobs even if LRU eviction subsequently
      // removes the newer entry. A late response cannot resurrect those invalidated buckets.
      for (const pending_job of pending.values()) {
        if (pending_job.key === job.key && pending_job.request_order < job.request_order)
          rememberNewerWrite(pending_job, snapshot);
      }
    }

    while (entries.length > max_entries) {
      const oldest = entries.reduce((a, b) => (a.order < b.order ? a : b));

      entries = entries.filter((entry) => entry !== oldest);
    }
  }

  /**
   * @param {Job} job @param {AbortSignal} [signal] @returns
   *   {Promise<import("./types.js").ChartDataResult<T>>}
   */
  function join(job, signal) {
    const consumer = Symbol();

    job.consumers.add(consumer);
    return new Promise((resolve, reject) => {
      let done = false;

      function release() {
        signal?.removeEventListener("abort", abort);
        job.controller.signal.removeEventListener("abort", abortedJob);
        job.consumers.delete(consumer);

        if (!job.settled && !job.consumers.size) job.controller.abort(createAbortError());
      }

      function abort() {
        if (done) return;

        done = true;
        release();
        reject(signal?.reason ?? createAbortError());
      }

      function abortedJob() {
        if (done) return;

        done = true;
        release();
        reject(job.controller.signal.reason ?? createAbortError());
      }

      job.promise.then(
        (value) => {
          if (done) return;

          done = true;
          release();
          resolve(value);
        },
        (error) => {
          if (done) return;

          done = true;
          release();
          reject(error);
        }
      );

      if (signal?.aborted) {
        abort();
        return;
      }

      if (job.controller.signal.aborted) {
        abortedJob();
        return;
      }

      signal?.addEventListener("abort", abort, { once: true });
      job.controller.signal.addEventListener("abort", abortedJob, { once: true });
    });
  }

  /** @param {import("./types.js").ChartQuery} query @param {ReadOptions} [options] */
  async function read(query, options = {}) {
    if (disposed || options.signal?.aborted) throw options.signal?.reason ?? createAbortError();

    validateOptions(options);

    const original = prepare(query);
    const planned = planRead(original, options);
    const { key } = planned;

    if (!planned.missing.length) {
      const value = createResult(planned.parts, planned.request, true);

      touch(planned.parts);
      stats.hits++;
      emit({ type: "hit", key, request: original });
      return value;
    }

    stats.misses++;
    emit({ type: "miss", key, request: original });

    const pending_key = chartCacheKey([
      epoch,
      key,
      original.interval,
      Number(original.startAt),
      Number(original.endAt),
      planned.reusable,
      planned.missing,
      planned.parts.map((part) => [part.id, Number(part.startAt), Number(part.endAt)])
    ]);

    const existing = pending.get(pending_key);

    if (existing && !existing.controller.signal.aborted) return join(existing, options.signal);

    const version = epoch;
    const controller = new AbortController();
    /** @type {Job} */
    const job = {
      controller,
      consumers: new Set(),
      settled: false,
      key,
      request: original,
      request_order: ++request_order,
      superseded: [],
      exact_superseded: false,
      promise: /** @type {any} */ (null)
    };

    function throwIfJobCancelled() {
      controller.signal.throwIfAborted();

      if (disposed) throw createAbortError();
    }

    /** @param {Request} request */
    async function fetchSnapshot(request) {
      throwIfJobCancelled();
      stats.requests++;

      const raw = await fetchRange({ ...request, signal: controller.signal });

      throwIfJobCancelled();
      return normalize(raw, request, original, key, planned.reusable, job.request_order);
    }

    /** @param {Request} request */
    async function fetchWholeRange(request) {
      let actual = request;
      let range = getRequestBounds(actual);
      let snapshot = await fetchSnapshot({ ...actual, ...range });

      if (snapshot.interval !== actual.interval) {
        actual = { ...actual, interval: snapshot.interval };
        range = getRequestBounds(actual);

        // A full response owns its interval. If its coarser buckets need wider aligned coverage,
        // fetch those bounds once; never mix it with staged pieces or retry indefinitely.
        if (
          Number(snapshot.startAt) > Number(range.startAt) ||
          Number(snapshot.endAt) < Number(range.endAt)
        ) {
          snapshot = await fetchSnapshot({ ...actual, ...range });

          if (snapshot.interval !== actual.interval)
            throw new Error("The source changed interval while aligning the full chart range.");
        }
      }

      return { actual, range, snapshot };
    }

    job.promise = Promise.resolve()
      .then(async () => {
        /** @type {Request} */
        let actual = original;
        let range = planned.range;
        let retained = planned.parts;
        /** @type {Entry[]} */
        let fetched = [];

        for (const gap of planned.missing) {
          const snapshot = await fetchSnapshot({ ...original, ...gap });

          if (original.opaque) {
            actual = {
              ...original,
              interval: snapshot.interval,
              startAt: snapshot.startAt,
              endAt: snapshot.endAt
            };

            range = getRequestBounds(actual);
            fetched = [snapshot];
            break;
          }

          const different_interval = snapshot.interval !== original.interval;
          const partial = retained.length > 0 || planned.missing.length > 1;
          const actual_request = { ...original, interval: snapshot.interval };
          const actual_range = getRequestBounds(actual_request);
          const covers_actual =
            Number(snapshot.startAt) <= Number(actual_range.startAt) &&
            Number(snapshot.endAt) >= Number(actual_range.endAt);

          if (
            (different_interval && (partial || !covers_actual)) ||
            ((!snapshot.reusable || snapshot.stitchable === false) && partial)
          ) {
            const whole = await fetchWholeRange(actual_request);

            actual = whole.actual;
            range = whole.range;
            fetched = [whole.snapshot];
            retained = [];
            break;
          }

          if (different_interval) {
            actual = actual_request;
            range = actual_range;
          }

          fetched.push(snapshot);
        }

        throwIfJobCancelled();

        const combined = fetched.reduce(
          (parts, snapshot) => replaceSections(parts, snapshot),
          retained
        );

        let parts = coverRange(combined, range, actual.interval);

        if (parts.length > 1 && adapter.canMerge?.(parts, actual) === false) {
          // Complete responses can still disagree on series membership. Let the server resolve
          // the full window rather than combining different ranked/selected sets locally.
          const whole = await fetchWholeRange(actual);

          actual = whole.actual;
          range = whole.range;
          fetched = [whole.snapshot];
          retained = [];
          parts = coverRange(fetched, range, actual.interval);
        }

        const value = createResult(parts, actual, false);

        throwIfJobCancelled();

        // Commit only after every fetch, coverage check and merge succeeds. Failed refreshes leave
        // the previous complete view available for the next reader.
        if (version === epoch) {
          touch(retained);
          storeSnapshots(fetched, job);
          rememberRollingRead(original, job.request_order);

          if (cache !== false) emit({ type: "stored", key, request: original });
        }

        return value;
      })
      .catch((error) => {
        if (!controller.signal.aborted) emit({ type: "error", key, request: original });

        throw error;
      })
      .finally(() => {
        job.settled = true;

        if (pending.get(pending_key) === job) pending.delete(pending_key);
      });

    pending.set(pending_key, job);
    return join(job, options.signal);
  }

  function invalidate() {
    epoch++;
    entries = [];
    rolling_reads.clear();
    emit({ type: "invalidate" });
  }

  /** @param {unknown} [reason] */
  function clear(reason = createAbortError()) {
    epoch++;
    entries = [];
    rolling_reads.clear();
    for (const job of pending.values()) job.controller.abort(reason);
    pending.clear();
    emit({ type: "clear" });
  }

  return {
    read,
    /** @param {import("./types.js").ChartQuery} query @param {ReadOptions} [options] */
    peek(query, options = {}) {
      if (disposed || options.signal?.aborted) return undefined;

      validateOptions(options);

      const planned = planRead(prepare(query), options);

      if (planned.missing.length) return undefined;

      const value = createResult(planned.parts, planned.request, true);

      touch(planned.parts);
      return value;
    },
    invalidate,
    clear,
    /** @param {unknown} [reason] */
    dispose(reason) {
      disposed = true;
      clear(reason);
      listeners.clear();
    },
    /** @param {(event: import("./types.js").ChartDataEvent) => void} listener */
    subscribe(listener) {
      if (disposed) return () => {};

      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    get entries() {
      prune();
      return entries.map(({ data, request_order, ...entry }) => ({
        ...entry,
        startAt: new Date(Number(entry.startAt)),
        endAt: new Date(Number(entry.endAt)),
        completeThrough: entry.completeThrough ? new Date(Number(entry.completeThrough)) : null,
        expiresAt: entry.accessedAt + duration
      }));
    },
    get stats() {
      return { ...stats };
    }
  };
}
