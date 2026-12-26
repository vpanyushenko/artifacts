/**
 * Normalize the value types accepted by chart families to one comparable number.
 *
 * @param {Date | string | number | null | undefined} value
 * @returns {number | null}
 */
export function normalizeAnnotationValue(value) {
  if (value instanceof Date) {
    const timestamp = value.getTime();

    return Number.isFinite(timestamp) ? timestamp : null;
  }

  if (typeof value === "number") return Number.isFinite(value) ? value : null;

  if (typeof value === "string") {
    const timestamp = new Date(value).getTime();

    return Number.isFinite(timestamp) ? timestamp : null;
  }

  return null;
}

/**
 * Normalize and clip one annotation to a visible chart domain.
 *
 * A nullish end is ongoing through the domain maximum. Equal normalized endpoints form a point.
 * Invalid, reversed, and non-overlapping ranges are ignored.
 *
 * @template {Date | string | number} Value
 * @param {import("./chart.d.ts").ChartAnnotationItem<Value>} annotation
 * @param {number} domainStart
 * @param {number} domainEnd
 * @returns {{
 *   annotation: import("./chart.d.ts").ChartAnnotationItem<Value>;
 *   start: number;
 *   end: number;
 *   isPoint: boolean;
 *   isOngoing: boolean;
 * } | null}
 */
export function clipAnnotationToDomain(annotation, domainStart, domainEnd) {
  if (!Number.isFinite(domainStart) || !Number.isFinite(domainEnd) || domainEnd < domainStart) {
    return null;
  }

  const start = normalizeAnnotationValue(annotation.start);
  const isOngoing = annotation.end == null;
  const end = isOngoing ? domainEnd : normalizeAnnotationValue(annotation.end);

  if (start == null || end == null || end < start) return null;

  const isPoint = !isOngoing && end === start;

  if (isPoint) {
    if (start < domainStart || start > domainEnd) return null;
  } else if (end < domainStart || start > domainEnd) {
    return null;
  }

  return {
    annotation,
    start: Math.max(domainStart, start),
    end: Math.min(domainEnd, end),
    isPoint,
    isOngoing
  };
}

/**
 * Return the timestamp buckets touched by an annotation. Timestamps must be ascending, each one the
 * start of its frame.
 *
 * A point annotation (`end` equal to `start`) selects the one frame containing it: the last frame
 * starting at or before the instant, or the first frame for an instant before it. Finite ranges
 * select every overlapping bucket. An annotation without an `end` is ongoing: it selects the bucket
 * containing its start and every later bucket.
 *
 * @template {Date | string | number} Value
 * @param {import("./chart.d.ts").ChartAnnotationItem<Value>} annotation
 * @param {(Date | string | number)[]} timestamps
 * @returns {number[]}
 */
export function getAnnotationBucketIndices(annotation, timestamps) {
  if (!timestamps.length) return [];

  const values = timestamps.map(normalizeAnnotationValue);

  if (values.some((value) => value == null)) return [];

  /** @type {number[]} */
  const normalizedTimestamps = /** @type {number[]} */ (values);

  const point_at = annotation.end == null ? null : normalizeAnnotationValue(annotation.start);

  if (point_at != null && normalizeAnnotationValue(annotation.end) === point_at) {
    let containing_index = 0;

    for (let index = 1; index < normalizedTimestamps.length; index += 1) {
      if (normalizedTimestamps[index] > point_at) break;

      containing_index = index;
    }

    return [containing_index];
  }

  const domainStart = normalizedTimestamps[0];
  const domainEnd = normalizedTimestamps[normalizedTimestamps.length - 1];
  const clipped = clipAnnotationToDomain(annotation, domainStart, domainEnd);

  if (!clipped) return [];

  /** @param {number} value */
  const nearestIndex = (value) => {
    let nearest = 0;
    let nearestDistance = Math.abs(normalizedTimestamps[0] - value);

    for (let index = 1; index < normalizedTimestamps.length; index += 1) {
      const distance = Math.abs(normalizedTimestamps[index] - value);

      if (distance < nearestDistance) {
        nearest = index;
        nearestDistance = distance;
      }
    }

    return nearest;
  };

  if (clipped.isOngoing) {
    const firstIndex = nearestIndex(clipped.start);

    return Array.from(
      { length: normalizedTimestamps.length - firstIndex },
      (_, offset) => firstIndex + offset
    );
  }

  const indices = [];

  for (let index = 0; index < normalizedTimestamps.length; index += 1) {
    const timestamp = normalizedTimestamps[index];
    const bucketStart =
      index === 0 ? domainStart : (normalizedTimestamps[index - 1] + timestamp) / 2;

    const bucketEnd =
      index === normalizedTimestamps.length - 1
        ? domainEnd
        : (timestamp + normalizedTimestamps[index + 1]) / 2;

    if (clipped.start <= bucketEnd && clipped.end >= bucketStart) indices.push(index);
  }

  return indices;
}

/**
 * @template {Date | string | number} Value
 * @param {import("./chart.d.ts").ChartAnnotationItem<Value>[]} annotations
 * @param {(Date | string | number)[]} timestamps
 * @param {number} timestampIndex
 * @returns {import("./chart.d.ts").ChartAnnotationItem<Value>[]}
 */
export function getAnnotationsForTimestamp(annotations, timestamps, timestampIndex) {
  if (timestampIndex < 0 || timestampIndex >= timestamps.length) return [];

  return annotations.filter((annotation) =>
    getAnnotationBucketIndices(annotation, timestamps).includes(timestampIndex)
  );
}

/**
 * Position an annotation segment over timestamp buckets without letting the first or last bucket
 * spill outside the range track. Timestamp values sit at bucket centers, except at the two domain
 * edges where the half bucket is clipped to the track.
 *
 * @param {number} startIndex
 * @param {number} endIndex
 * @param {number} bucketCount
 * @returns {{ left: number; width: number } | null}
 */
export function getAnnotationSegmentPosition(startIndex, endIndex, bucketCount) {
  if (
    !Number.isInteger(startIndex) ||
    !Number.isInteger(endIndex) ||
    !Number.isInteger(bucketCount) ||
    bucketCount < 1 ||
    startIndex < 0 ||
    endIndex < startIndex ||
    endIndex >= bucketCount
  ) {
    return null;
  }

  if (bucketCount === 1) return { left: 0, width: 100 };

  const step = 100 / (bucketCount - 1);
  const left = Math.max(0, startIndex * step - step / 2);
  const right = Math.min(100, endIndex * step + step / 2);

  return { left, width: right - left };
}

/** A badge is a hit target carrying a count, so it never renders narrower than this. */
export const MIN_ANNOTATION_BADGE_PX = 25;

/**
 * Clipped, widened and merged annotation badges for one time axis. Only BADGES merge; the bands
 * underneath stay literal, since merging those erases the healthy gap between two incidents.
 *
 * @param {{
 *   annotations: import("./chart.d.ts").ChartAnnotationItem<any>[];
 *   domainStart: number;
 *   domainEnd: number;
 *   toPixel: (value: number) => number;
 *   width: number;
 *   minWidth?: number;
 *   edgeSpacePx?: { left: number; right: number };
 * }} options
 *   `edgeSpacePx` is the chart padding outside the plot on each side.
 */
export function buildAnnotationBadges({
  annotations,
  domainStart,
  domainEnd,
  toPixel,
  width,
  minWidth = MIN_ANNOTATION_BADGE_PX,
  edgeSpacePx = { left: 0, right: 0 }
}) {
  if (!annotations?.length || !width || domainEnd <= domainStart) return [];

  const clipped = annotations
    .flatMap((annotation) => {
      const span = clipAnnotationToDomain(annotation, domainStart, domainEnd);

      if (!span) return [];

      let x1 = toPixel(span.start);
      let x2 = toPixel(span.end);

      // Widened around its midpoint, so a point annotation stays clickable and shows its count
      // instead of collapsing to a hairline. At the plot's edge it may spill into the chart's
      // padding by up to half its width, which keeps it centered on its line; beyond that it is
      // clamped so it is never cut off.
      if (x2 - x1 < minWidth) {
        const badge_width = Math.min(minWidth, width);
        const mid = (x1 + x2) / 2;
        const min_x1 = -Math.min(edgeSpacePx.left, badge_width / 2);
        const max_x1 = width - badge_width + Math.min(edgeSpacePx.right, badge_width / 2);

        x1 = Math.max(min_x1, Math.min(max_x1, mid - badge_width / 2));
        x2 = x1 + badge_width;
      }

      return [{ x1, x2, items: [annotation], isOngoing: span.isOngoing }];
    })
    .sort((a, b) => a.x1 - b.x1);

  /** @type {typeof clipped} */
  const merged = [];

  for (const badge of clipped) {
    const previous = merged[merged.length - 1];

    if (previous && badge.x1 - previous.x2 < minWidth) {
      previous.x2 = Math.max(previous.x2, badge.x2);
      previous.items.push(...badge.items);
      previous.isOngoing = previous.isOngoing || badge.isOngoing;
    } else {
      merged.push({ ...badge, items: [...badge.items] });
    }
  }

  return merged.map((badge) => ({
    x1_px: badge.x1,
    width_px: Math.max(Math.min(minWidth, width), badge.x2 - badge.x1),
    count: badge.items.length,
    items: badge.items,
    isOngoing: badge.isOngoing
  }));
}
