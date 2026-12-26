import { untrack } from "svelte";
import { getAnnotationsForTimestamp } from "./annotations.js";
import { detectBucketCalendar, detectBucketInterval, formatFrameDate } from "./buckets.js";
import { getSyncTimeline, joinSyncTimeline } from "./sync.svelte.js";
import { getTimeSeriesFrame } from "./timeseries.js";

/**
 * Creates reactive time series state for scrubbing through timestamped data. Must be called during
 * component initialization (needs lifecycle context).
 *
 * A row with `y: null` is a gap. It keeps its timestamp's frame on the strip, so a frame made only
 * of gaps is still a frame (a pie reads it as "No data") rather than a missing one.
 *
 * @template {{ x: Date; y: number | null; z: string }} Row
 * @param {{
 *   data: () => Row[];
 *   annotations?: () => import("./chart.d.ts").ChartAnnotationItem<Date | string>[];
 *   syncKey?: () => string | undefined;
 *   timezone?: () => string;
 * }} opts
 */
export function createTimeSeriesState(opts) {
  let byTimestampMap = $derived.by(() => {
    const raw = opts.data();

    return raw.reduce((acc, d) => {
      const timestamp = d.x.toISOString();
      const existing = acc.get(timestamp) || [];

      existing.push(d);
      acc.set(timestamp, existing);
      return acc;
    }, /** @type {Map<string, Row[]>} */ (new Map()));
  });

  let uniqueTimestamps = $derived(
    [...new Set(opts.data().map((p) => p.x.toISOString()))].sort(
      (a, b) => new Date(a).getTime() - new Date(b).getTime()
    )
  );

  const initial_timestamp_count = untrack(
    () => new Set(opts.data().map((point) => point.x.toISOString())).size
  );

  let timestampIndex = $state(Math.max(0, initial_timestamp_count - 1));

  let timestamp = $derived(uniqueTimestamps[timestampIndex]);

  $effect(() => {
    timestampIndex = Math.max(0, uniqueTimestamps.length - 1);
  });

  $effect(() => {
    const sync_key = opts.syncKey?.();

    if (!sync_key) return;

    return joinSyncTimeline(sync_key);
  });

  $effect(() => {
    const sync_key = opts.syncKey?.();

    if (!sync_key) return;

    const timeline = getSyncTimeline(sync_key);
    const target_time = timeline.time?.getTime();

    if (target_time != null && uniqueTimestamps.length > 0) {
      let nearest_index = 0;
      let nearest_distance = Infinity;

      for (let index = 0; index < uniqueTimestamps.length; index++) {
        const distance = Math.abs(new Date(uniqueTimestamps[index]).getTime() - target_time);

        if (distance < nearest_distance) {
          nearest_index = index;
          nearest_distance = distance;
        }
      }

      timestampIndex = nearest_index;
    }
  });

  let currentAnnotations = $derived.by(() => {
    const annotations = opts.annotations?.() ?? [];

    return getAnnotationsForTimestamp(annotations, uniqueTimestamps, timestampIndex);
  });

  let display = $derived.by(() => {
    return getTimeSeriesFrame(byTimestampMap, timestamp);
  });

  // Named the way the frame controls name it, so a day bucket reads the same date in the chart's
  // header as under its scrubber instead of rolling back a day in a behind-UTC zone.
  let frame_dates = $derived(uniqueTimestamps.map((one) => new Date(one)));
  let interval = $derived(detectBucketInterval(frame_dates));
  let calendar = $derived(detectBucketCalendar(frame_dates, interval));
  let label = $derived(
    timestamp
      ? formatFrameDate(new Date(timestamp), interval, opts.timezone?.() ?? "local", calendar)
      : ""
  );

  return {
    get byTimestampMap() {
      return byTimestampMap;
    },
    get uniqueTimestamps() {
      return uniqueTimestamps;
    },
    get timestampIndex() {
      return timestampIndex;
    },
    set timestampIndex(v) {
      timestampIndex = v;
    },
    get timestamp() {
      return timestamp;
    },
    get display() {
      return display;
    },
    get label() {
      return label;
    },
    get currentAnnotations() {
      return currentAnnotations;
    }
  };
}
