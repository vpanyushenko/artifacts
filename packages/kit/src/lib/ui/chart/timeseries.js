/**
 * Return the selected time-series frame exactly as supplied, including a valid all-zero frame.
 * Empty means the timestamp is absent; zero is still measured data.
 *
 * @template {{ x: Date; y: number | null; z: string }} Row
 * @param {Map<string, Row[]> | undefined} frames
 * @param {string | undefined} timestamp
 * @returns {Row[]}
 */
export function getTimeSeriesFrame(frames, timestamp) {
  if (!frames || !timestamp) return [];

  return frames.get(timestamp) ?? [];
}

/**
 * The reading a one-value chart (a stat, a gauge) shows for a cursor time: the row of the bucket
 * holding `time`, which is the last row starting at or before it. Null before the first row.
 *
 * @template {{ x: Date }} Row
 * @param {Row[]} rows Ascending by `x`
 * @param {Date} time
 * @returns {Row | null}
 */
export function findReadingAt(rows, time) {
  let found = null;

  for (const row of rows) {
    if (row.x.getTime() > time.getTime()) break;

    found = row;
  }

  return found;
}
