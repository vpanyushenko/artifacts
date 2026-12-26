import { readTabStops } from "../../utils/dialog-focus.js";
import { findTopLayer } from "../../utils/overlay-stack.js";

// Where focus goes when a dropdown closes with focus inside it, however it closes (Esc, a pick, a
// click outside on nothing that takes focus, or code from outside: hideDropdown, a control switched
// off, its row removed): back to the control that opened it; where that control is gone or can't
// take focus, to the control Tab would reach next from its place, else the one before it, never the
// page.

// What can open a dropdown. A tooltip's frame around one takes tabindex -1 and never is one.
const TRIGGER_SELECTOR = "button, a[href], [role='button'], [tabindex]:not([tabindex='-1'])";
// A control that says it opens one.
const OPENER_SELECTOR = "[aria-haspopup]:not([aria-haspopup='false']), [aria-expanded]";
// What a press can land on and act on, focus or not: Safari gives a pressed button no focus.
const PRESSABLE_SELECTOR =
  "a[href], area[href], button:not(:disabled), input:not(:disabled):not([type='hidden']), select:not(:disabled), textarea:not(:disabled), summary, iframe, [contenteditable]:not([contenteditable='false']), [tabindex]";

/**
 * Where a control sits: it and each element around it up to the body, with the elements beside
 * each, so the control Tab would reach next from there can still be found once it, or a part around
 * it such as its row, is gone.
 *
 * @typedef {{ node: Element; next: Element | null; previous: Element | null }[]} FocusPlace
 */

/**
 * The control that opens a dropdown: the one with focus now, as it opens, in its wrapper or in its
 * named opener; else the one in its wrapper that says it opens it (`aria-haspopup`,
 * `aria-expanded`); else the wrapper's first control outside its popover; else its named opener.
 *
 * @param {Element | null | undefined} wrapper The dropdown's `.tg-dropdown-wrapper`.
 * @param {Element | null | undefined} popover Its popover, whose own controls never open it.
 * @param {HTMLElement | null} [opener] A control outside its wrapper that opens it too (a date
 *   field's input, an editor whose block opens it).
 * @returns {HTMLElement | null}
 */
export function findDropdownTrigger(wrapper, popover, opener = null) {
  const focused = document.activeElement;

  if (
    focused instanceof HTMLElement &&
    !popover?.contains(focused) &&
    (wrapper?.contains(focused) || opener?.contains(focused))
  ) {
    return focused;
  }

  const controls = Array.from(wrapper?.querySelectorAll(TRIGGER_SELECTOR) ?? []).filter(
    /** @returns {control is HTMLElement} */
    (control) => control instanceof HTMLElement && !popover?.contains(control)
  );

  return (
    controls.find((control) => control.matches(OPENER_SELECTOR)) ?? controls[0] ?? opener ?? null
  );
}

/**
 * Whether a press landed on a control that acts on it (a field, a button, a link), whether or not
 * the browser gave it focus.
 *
 * @param {EventTarget | null} target
 */
export function isPressOnControl(target) {
  return target instanceof Element && Boolean(target.closest(PRESSABLE_SELECTOR));
}

/**
 * @param {Element} element
 * @returns {FocusPlace}
 */
export function readFocusPlace(element) {
  /** @type {FocusPlace} */
  const place = [];

  for (let node = /** @type {Element | null} */ (element); node; node = node.parentElement) {
    if (node === document.body) break;

    place.push({ node, next: node.nextElementSibling, previous: node.previousElementSibling });
  }

  return place;
}

/**
 * Hands focus back once a dropdown that held it has closed, unless something took it since (a
 * dialog a pick opened, the next dropdown): to the control that opened it, else near its place.
 *
 * @param {{
 *   trigger: HTMLElement | null;
 *   place: FocusPlace | null;
 *   popover: Element | null | undefined;
 *   isRestingLook: boolean;
 * }} closed
 *   `popover` is the closed popover, whose fading copy may still hold focus; `isRestingLook`, whether
 *   the trigger takes focus back with no ring, as a Menu's Esc, picks and clicks outside leave it.
 *   Closed by code later, it shows the focus ring as focus does, so the person sees where it went.
 */
export function returnDropdownFocus({ trigger, place, popover, isRestingLook }) {
  const focused = document.activeElement;
  const is_focus_lost =
    !focused || focused === document.body || Boolean(popover?.contains(focused));

  if (!is_focus_lost) return;
  if (trigger && focusTrigger(trigger, isRestingLook)) return;
  if (place) focusNear(place, popover);
}

/**
 * @param {HTMLElement} trigger
 * @param {boolean} is_resting_look
 */
function focusTrigger(trigger, is_resting_look) {
  if (!trigger.isConnected) return false;

  if (is_resting_look) {
    trigger.style.setProperty("--tg-menu-resting-box-shadow", readRestingBoxShadow(trigger));
    trigger.setAttribute("data-tg-menu-restored-focus", "");
  }

  trigger.focus({ preventScroll: true });

  if (document.activeElement !== trigger) {
    clearRestoredFocus(trigger);
    return false;
  }

  if (is_resting_look) {
    trigger.addEventListener("blur", () => clearRestoredFocus(trigger), { once: true });
  }

  return true;
}

/** @param {HTMLElement} trigger */
function clearRestoredFocus(trigger) {
  trigger.removeAttribute("data-tg-menu-restored-focus");
  trigger.style.removeProperty("--tg-menu-resting-box-shadow");
}

// The trigger's shadow at rest, never a frame of its focus ring fading out since the menu opened:
// a pick made within the fade (Enter, Down, Enter, quickly) would keep part of the ring.
/** @param {HTMLElement} element */
function readRestingBoxShadow(element) {
  for (const animation of element.getAnimations()) {
    if ("transitionProperty" in animation && animation.transitionProperty === "box-shadow") {
      animation.finish();
    }
  }

  return getComputedStyle(element).boxShadow;
}

/**
 * Focuses the control Tab would reach next from a place, else the one before it, inside the top
 * layer (a dialog, a drawer) while one is open.
 *
 * @param {FocusPlace} place
 * @param {Element | null | undefined} popover The closed popover, never a place for focus.
 */
function focusNear(place, popover) {
  const point = readPoint(place);

  if (!point) return;

  const layer = findTopLayer()?.element;
  const root = layer instanceof HTMLElement && !popover?.contains(layer) ? layer : document.body;
  const stops = readTabStops(root).filter((stop) => stop.tabIndex >= 0 && !popover?.contains(stop));
  const split = stops.findIndex((stop) => isPastPoint(stop, point));
  const after = split < 0 ? [] : stops.slice(split);
  const before = (split < 0 ? stops : stops.slice(0, split)).reverse();

  for (const stop of [...after, ...before]) {
    stop.focus();

    if (document.activeElement === stop) return;
  }
}

/**
 * Where a place is in the page now, as a point between controls: just past the control while it is
 * still there; else where the part of it that went was, between the elements beside it; else at the
 * start of what is left around it.
 *
 * @param {FocusPlace} place
 * @returns {{ node: Element; isPastNode: boolean } | null}
 */
function readPoint(place) {
  const kept = place.findIndex(({ node }) => node.isConnected);

  if (kept === 0) return { node: place[0].node, isPastNode: true };

  const gone = place[kept < 0 ? place.length - 1 : kept - 1];

  if (!gone) return null;
  if (gone.next?.isConnected) return { node: gone.next, isPastNode: false };
  if (gone.previous?.isConnected) return { node: gone.previous, isPastNode: true };
  if (kept < 0) return null;

  return { node: place[kept].node, isPastNode: false };
}

/**
 * Whether a control comes after the point, in the page's order.
 *
 * @param {Element} control
 * @param {{ node: Element; isPastNode: boolean }} point
 */
function isPastPoint(control, { node, isPastNode }) {
  if (control === node) return !isPastNode;

  const position = node.compareDocumentPosition(control);

  if (!(position & Node.DOCUMENT_POSITION_FOLLOWING)) return false;

  // A control inside the node is past its start, but not past its end.
  return !isPastNode || !(position & Node.DOCUMENT_POSITION_CONTAINED_BY);
}
