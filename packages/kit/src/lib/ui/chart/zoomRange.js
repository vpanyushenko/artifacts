// Where a chart's gestures and brush put its range, in epoch milliseconds, end exclusive.

/**
 * @typedef {{ start_ms: number; end_ms: number; min_span: number; max_span: number }} ZoomLimits
 *
 * @typedef {{ start: number; end: number }} ZoomRange
 */

/**
 * The range inside the limits as they are now: its span between the narrowest and the widest
 * (widened or narrowed about its centre), its start within the bounds, so limits that change after
 * a zoom move the range with them.
 *
 * @param {ZoomRange} range
 * @param {ZoomLimits} limits
 * @returns {ZoomRange}
 */
export function fitZoomRange(range, limits) {
  const span = Math.min(Math.max(range.end - range.start, limits.min_span), limits.max_span);
  const centred_start = (range.start + range.end - span) / 2;
  const start = Math.max(limits.start_ms, Math.min(limits.end_ms - span, centred_start));

  return { start, end: start + span };
}

/**
 * The range scaled by `zoomBy` about `anchorRatio` (0 its left edge, 1 its right), then shifted by
 * `panBy` of the new span, inside the limits. A zoom stops at the narrowest or widest span rather
 * than turning into its opposite there, and a range wider than the bounds comes inside them.
 *
 * @param {ZoomRange} range
 * @param {ZoomLimits} limits
 * @param {{ zoomBy?: number; anchorRatio?: number; panBy?: number }} [move]
 * @returns {ZoomRange}
 */
export function scaleZoomRange(range, limits, { zoomBy = 1, anchorRatio = 0.5, panBy = 0 } = {}) {
  const { start_ms, end_ms, min_span, max_span } = limits;
  const span = range.end - range.start;
  let next_span = span * zoomBy;

  if (zoomBy < 1) next_span = Math.max(next_span, Math.min(span, min_span));
  if (zoomBy > 1) next_span = Math.min(next_span, Math.max(span, max_span));

  next_span = Math.min(next_span, max_span);

  const unclamped_start = range.start + anchorRatio * (span - next_span) + panBy * next_span;
  const next_start = Math.max(start_ms, Math.min(end_ms - next_span, unclamped_start));

  return { start: Math.round(next_start), end: Math.round(next_start + next_span) };
}

/**
 * A brushed selection as a range: what onbrush gets, a snapped selection's inclusive last
 * millisecond made its exclusive end.
 *
 * @param {{ start: Date; end: Date }} selection
 * @param {boolean} is_snapped
 * @returns {ZoomRange}
 */
export function readBrushedZoomRange(selection, is_snapped) {
  return {
    start: selection.start.getTime(),
    end: selection.end.getTime() + (is_snapped ? 1 : 0)
  };
}
