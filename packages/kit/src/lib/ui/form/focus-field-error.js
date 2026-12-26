const FOCUSABLE =
  'input:not([type="hidden"]), select, textarea, button, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/**
 * Brings the first field in a form that shows an error into view, its error's words with it, and
 * focuses it, so a screen reader reads the error and the next key goes into the field. A field that
 * isn't drawn (a tab not shown) is passed over.
 *
 * @param {HTMLElement} form
 * @returns {boolean} Whether a field took focus.
 */
export function focusFirstFieldError(form) {
  const invalid = Array.from(form.querySelectorAll('[aria-invalid="true"]')).find(
    (element) => element instanceof HTMLElement && isDrawn(element)
  );

  if (!(invalid instanceof HTMLElement)) return false;

  const control = invalid.matches(FOCUSABLE) ? invalid : invalid.querySelector(FOCUSABLE);

  if (!(control instanceof HTMLElement)) return false;

  // The field with its error's words, wherever they show (in its label's place, or under it): the
  // closest element holding them all, within the form.
  const words = (invalid.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .map((id) => (id ? document.getElementById(id) : null))
    .filter((element) => element !== null && form.contains(element));

  /** @type {HTMLElement} */
  let shown = invalid;

  while (shown !== form && shown.parentElement && words.some((word) => !shown.contains(word))) {
    shown = shown.parentElement;
  }

  const reduce_motion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  control.focus({ preventScroll: true });
  shown.scrollIntoView({ block: "nearest", behavior: reduce_motion ? "auto" : "smooth" });
  // A field with no label or caption opens its error's words now, the save having brought it here
  // (FieldErrorLine.svelte); focus from anywhere else opens nothing.
  control.dispatchEvent(new CustomEvent(FIELD_ERROR_FOCUS_EVENT, { bubbles: true }));

  return document.activeElement === control;
}

/** What a field hears when a save's error brings focus to it. */
export const FIELD_ERROR_FOCUS_EVENT = "tgfielderrorfocus";

/** @param {HTMLElement} element */
function isDrawn(element) {
  return typeof element.checkVisibility === "function"
    ? element.checkVisibility()
    : element.getClientRects().length > 0;
}
