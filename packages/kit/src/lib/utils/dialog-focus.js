import { on } from "svelte/events";
import { findTopLayer } from "./overlay-stack.js";

// What Tab stops on inside a layer: enabled controls and anything put in the Tab order.
const TABBABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/**
 * The Tab stops inside a layer, in order: shown, and not inert.
 *
 * @param {HTMLElement} root
 */
export function readTabStops(root) {
  return Array.from(root.querySelectorAll(TABBABLE_SELECTOR)).filter(
    /** @returns {element is HTMLElement} */
    (element) =>
      element instanceof HTMLElement &&
      !element.closest("[inert]") &&
      element.getClientRects().length > 0
  );
}

/**
 * Focus while a modal layer (a dialog, a drawer) is open, as a native modal dialog keeps it. Call
 * it as the layer opens, before it draws, so it reads the focus it opened from:
 *
 * - Focus moves into the layer once it has drawn, onto the layer itself (named by its label), unless
 *   something in it already took focus, such as a field set to focus as it opens;
 * - Tab and Shift+Tab go round inside it while it is the top layer, so focus never reaches the page
 *   behind; a layer above it (a menu, the command palette) keeps its own keys;
 * - Closing hands focus back to where it was, when focus was left in the closing layer or lost.
 *
 * The layer's element takes tabindex="-1", so it can hold focus without being a Tab stop.
 *
 * @param {() => HTMLElement | undefined} getRoot The layer's element, once it has drawn.
 * @returns {() => void} Releases focus as the layer closes.
 */
export function holdDialogFocus(getRoot) {
  let opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  // After its content, and any field in it that focuses itself as it opens, have drawn.
  const first_focus = requestAnimationFrame(() => {
    const root = getRoot();
    const focused = document.activeElement;

    // Focus moved on outside it since it opened: a menu whose item opened it has handed focus back
    // to its button (focus-return.js), and the item leaves with the menu. Closing goes back there.
    if (focused instanceof HTMLElement && focused !== document.body && !root?.contains(focused)) {
      opener = focused;
    }

    if (root && !root.contains(document.activeElement)) root.focus({ preventScroll: true });
  });

  /** @param {KeyboardEvent} event */
  function keepTabInside(event) {
    if (event.key !== "Tab" || event.defaultPrevented) return;

    const root = getRoot();

    if (!root || findTopLayer()?.element !== root) return;

    const stops = readTabStops(root);
    const active = document.activeElement;
    const index = active instanceof HTMLElement ? stops.indexOf(active) : -1;
    const is_inside = Boolean(active && root.contains(active));

    if (stops.length === 0) {
      event.preventDefault();
      root.focus({ preventScroll: true });
      return;
    }

    // Past either end, or from outside the layer, Tab comes round to its other end.
    if (event.shiftKey && (index <= 0 || !is_inside)) {
      event.preventDefault();
      stops[stops.length - 1].focus();
    } else if (!event.shiftKey && (index === stops.length - 1 || !is_inside)) {
      event.preventDefault();
      stops[0].focus();
    } else if (index === -1) {
      // From the layer itself or a control off the Tab order, the next stop in order.
      event.preventDefault();
      stops[0].focus();
    }
  }

  const stop_keeping_tab = on(window, "keydown", keepTabInside);

  return () => {
    cancelAnimationFrame(first_focus);
    stop_keeping_tab();

    const root = getRoot();
    const active = document.activeElement;
    const is_focus_lost =
      !active || active === document.body || Boolean(root && root.contains(active));

    if (is_focus_lost && opener?.isConnected && !opener.closest("[inert]")) {
      opener.focus({ preventScroll: true });
    }
  };
}
