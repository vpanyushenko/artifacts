/**
 * Whether a press on `element` is let off, by `js-tg-nohide-dropdown` on it or on anything around
 * it, so it closes no popover. Inside the popover asking, only what is in it too lets a press off:
 * one written in a wrapper that is let off still closes on a pick.
 *
 * @param {Element | null | undefined} element
 * @param {Element | null | undefined} popover
 */
export function isLetOff(element, popover) {
  const let_off_by = element?.closest(".js-tg-nohide-dropdown");

  if (!element || !let_off_by) return false;

  return !popover?.contains(element) || popover.contains(let_off_by);
}
