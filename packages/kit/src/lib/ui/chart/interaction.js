/** What every clickable svg element in a chart needs, in one place so the marks cannot drift apart. */

/**
 * Keeps a click on a chart CONTROL from also being a click on the chart: without it the focus ring
 * parks on the plot and the container reads the same mousedown as the start of a brush.
 *
 * @param {MouseEvent} event
 */
export function isolateChartGesture(event) {
  event.preventDefault();
  event.stopPropagation();
}

/**
 * Enter or Space activates, and Space does not also scroll the page.
 *
 * A native `<button>` gets this free; an svg element with `role="button"` does not.
 *
 * @param {KeyboardEvent} event
 * @param {() => void} activate
 */
export function activateOnKey(event, activate) {
  if (event.key !== "Enter" && event.key !== " ") return;

  event.preventDefault();
  activate();
}

/**
 * Role and tabindex for an element that is clickable only when a handler was supplied. Spread
 * rather than inlined: the a11y check reads `role` as a literal and cannot follow a ternary.
 *
 * @param {((...args: any[]) => void) | undefined} handler
 */
export function interactiveAttributes(handler) {
  return handler ? { role: "button", tabindex: 0 } : { role: "presentation" };
}
