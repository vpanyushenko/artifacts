/**
 * The horizontal transform for a tooltip that fits on neither side of its anchor: centered on the
 * anchor, but never past either edge of its container, so a card that clips its overflow cannot cut
 * it off. Percentages in a transform resolve against the tooltip's own width, so the browser keeps
 * it inside even while its content, and so its width, changes. A tooltip wider than its container
 * starts at the container's left edge. With no container width yet, only the left edge is held.
 *
 * @param {{ anchorX: number; containerWidth: number | null }} options In px, relative to the
 *   positioning container. The tooltip's `left` must be `anchorX`.
 * @returns {string}
 */
export function resolveCenteredTooltipTranslate({ anchorX, containerWidth }) {
  const left_edge = `${-anchorX}px`;

  if (containerWidth === null) return `translateX(max(${left_edge}, -50%))`;

  return `translateX(clamp(${left_edge}, -50%, calc(${containerWidth - anchorX}px - 100%)))`;
}
