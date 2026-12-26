/**
 * @param {{
 *   start: Date;
 *   end: Date;
 *   currentTime: Date;
 *   incompleteFrom?: Date;
 *   pendingRanges?: { start: Date; end: Date }[];
 * }} options
 */
export function isBucketPending({ start, end, currentTime, incompleteFrom, pendingRanges }) {
  if (pendingRanges !== undefined)
    return end > start && pendingRanges.some((range) => range.start < end && range.end > start);

  const now = currentTime.getTime();
  const boundary = Math.min(now, incompleteFrom?.getTime() ?? now);

  return start.getTime() <= now && end.getTime() > start.getTime() && end.getTime() > boundary;
}

/**
 * A window summary depends on every bucket; a cursor value depends on its selected bucket.
 *
 * @param {{ at?: Date; incompleteFrom?: Date; pendingRanges?: { start: Date; end: Date }[] }} options
 */
export function isPointPending({ at, incompleteFrom, pendingRanges }) {
  if (pendingRanges !== undefined)
    return pendingRanges.some((range) => !at || (at >= range.start && at < range.end));

  return incompleteFrom !== undefined && (!at || at >= incompleteFrom);
}

/**
 * @param {import("./channels.js").ChartPoint[]} points
 * @param {(point: import("./channels.js").ChartPoint) => boolean} isPending
 * @returns {{ start: Date; end: Date }[]}
 */
export function getPendingSegments(points, isPending) {
  /** @type {{ start: Date; end: Date }[]} */
  const segments = [];

  for (let index = 0; index < points.length; index++) {
    const point = points[index];
    const previous = points[index - 1];

    if (point.y === null || !isPending(point)) continue;

    const last = segments[segments.length - 1];

    if (last && last.end.getTime() === previous?.x.getTime()) last.end = point.x;
    else segments.push({ start: point.x, end: point.x });
  }

  return segments;
}
