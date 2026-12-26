/**
 * Shared math and data-shaping helpers for chart components.
 *
 * Prefer importing `max`, `min`, `extent`, `sum`, `mean` from here rather than using
 * `Math.max(...arr)` / `Math.min(...arr)` in chart code — spreading a large array into those native
 * calls overflows the JS call stack above ~100k arguments. d3-array's implementations loop pairwise
 * and are safe at any size.
 */

export { extent, group, max, mean, min, rollup, sum } from "d3-array";

/**
 * One row of time-aligned series data. `time` is the timestamp; every other string key maps to the
 * value of that series at that timestamp. `null` means the series has no measurement there (a gap),
 * which renderers treat differently from a measured 0.
 *
 * @typedef {{ time: Date; [key: string]: Date | number | null }} TimeRow
 */

/**
 * Flat-point count (timestamps × series, not distinct timestamps) above which `toTimeRows` bins
 * rows to keep rendering cost bounded.
 *
 * Binned rows are synthetic: their timestamps are sampled from the middle of each bin, so the
 * spacing between them no longer describes a real period. Callers that infer meaning from row
 * spacing must consult this before doing so.
 */
export const TIME_ROW_DOWNSAMPLE_THRESHOLD = 10000;

/**
 * Fold a flat {x, y, z}[] stream into one row per timestamp, shaped so d3.stack can consume it: `{
 * time: Date, [key_a]: number, [key_b]: number, ... }`.
 *
 * When `data.length` exceeds `threshold`, the rows are binned into at most `target` buckets by
 * averaging values within each bucket. This keeps both rendering cost and scale computation bounded
 * regardless of input size.
 *
 * @param {{ x: Date; y: number | null; z: string }[]} data
 * @param {Iterable<string>} keys Series keys (typically `d3.group(data, d => d.z).keys()`)
 * @param {{ threshold?: number; target?: number }} [opts]
 * @returns {TimeRow[]}
 */
export function toTimeRows(
  data,
  keys,
  { threshold = TIME_ROW_DOWNSAMPLE_THRESHOLD, target = 200 } = {}
) {
  if (!data.length) return [];

  const time_map = new Map();

  for (let i = 0; i < data.length; i++) {
    const d = data[i];
    const t = d.x.getTime();
    let inner = time_map.get(t);

    if (!inner) {
      inner = new Map();
      time_map.set(t, inner);
    }

    inner.set(d.z, d.y);
  }

  const sorted_times = Array.from(time_map.keys()).sort((a, b) => a - b);
  const key_list = Array.from(keys);

  let time_points = sorted_times;

  if (data.length > threshold) {
    const bin_size = Math.ceil(sorted_times.length / target);
    const bins = new Array(Math.ceil(sorted_times.length / bin_size));
    let bin_idx = 0;

    for (let i = 0; i < sorted_times.length; i += bin_size) {
      const end = Math.min(i + bin_size, sorted_times.length);
      const bin_len = end - i;
      const bin_middle = sorted_times[i + (bin_len >> 1)];
      const bin_data = new Map();

      for (let k = 0; k < key_list.length; k++) {
        const key = key_list[k];
        // Nulls (gaps) are skipped so a downsampled bin doesn't average gaps in as zeros; a bin
        // that is entirely gaps stays a gap. Absent entries keep the old zero-fill behavior.
        let total = 0;
        let measured = 0;

        for (let j = i; j < end; j++) {
          const value = time_map.get(sorted_times[j])?.get(key);

          if (value === null) continue;

          total += value || 0;
          measured++;
        }

        bin_data.set(key, measured === 0 ? null : total / measured);
      }

      time_map.set(bin_middle, bin_data);
      bins[bin_idx++] = bin_middle;
    }

    time_points = bins;
  }

  /** @type {TimeRow[]} */
  const rows = new Array(time_points.length);

  for (let i = 0; i < time_points.length; i++) {
    const t = time_points[i];
    const td = time_map.get(t);
    /** @type {TimeRow} */
    const row = { time: new Date(t) };

    for (let k = 0; k < key_list.length; k++) {
      const key = key_list[k];
      // A stored null is a real gap and must survive; an absent key just means this series has no
      // entry at a timestamp another series does, which keeps the old zero-fill behavior.
      const value = td?.get(key);

      row[key] = value === undefined ? 0 : value;
    }

    rows[i] = row;
  }

  return rows;
}

/**
 * Smallest gap in milliseconds between consecutive times. Used to pad x-axis domains so edge
 * bars/points aren't clipped.
 *
 * @param {Date[]} times Must be sorted ascending
 * @returns {number} 0 if fewer than 2 entries
 */
export function smallestTimeStepMs(times) {
  if (times.length < 2) return 0;

  let min_step = Infinity;

  for (let i = 1; i < times.length; i++) {
    const step = times[i].getTime() - times[i - 1].getTime();

    if (step < min_step) min_step = step;
  }

  return min_step === Infinity ? 0 : min_step;
}
