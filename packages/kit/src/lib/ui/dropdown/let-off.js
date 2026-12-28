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

/**
 * What a press lands on: the element itself and, on a label, the control it activates. A control
 * that opens and closes a popover itself is let off through its label too: otherwise the press on
 * the label would close the popover, and the click the browser sends on to the control would open it
 * again, so clicking a date field's label never shut its calendar.
 *
 * @param {EventTarget | null} target
 * @returns {Element[]}
 */
function readPressed(target) {
  if (!(target instanceof Element)) return [];

  const control = target.closest("label")?.control;

  return control ? [target, control] : [target];
}

/**
 * Whether a press on `target` leaves `popover` open: one let off by `js-tg-nohide-dropdown`, or one
 * outside it that its own `keepOpenOn` says yes to.
 *
 * @param {EventTarget | null} target
 * @param {{
 *   popover: Element | null | undefined;
 *   keepOpenOn?: (pressed: Element) => boolean;
 * }} asking
 */
export function isPressLetOff(target, { popover, keepOpenOn }) {
  return readPressed(target).some(
    (pressed) =>
      isLetOff(pressed, popover) ||
      Boolean(keepOpenOn && !popover?.contains(pressed) && keepOpenOn(pressed))
  );
}
