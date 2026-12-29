import { followBox, readDrawnBox } from "../../utils/follow-box.js";

/**
 * A place to hang a popover from, in the window's pixels, as getBoundingClientRect gives them. With
 * no size it is a point, such as the pointer's.
 *
 * @typedef {object} PopoverAnchorBox
 * @property {number} x
 * @property {number} y
 * @property {number} [width]
 * @property {number} [height]
 * @property {Element} [inside] What the place is in: once a panel around that has scrolled the place
 *   away, it's out of view. Left out, only the window's edges count.
 */

/**
 * What a popover hangs from: an element, a Range (selected words), or a function giving a box or a
 * point, or null once there is none.
 *
 * @typedef {Element | Range | (() => PopoverAnchorBox | null | undefined)} PopoverAnchor
 */

/**
 * Where an element is drawn; null once it's out of the page, or drawn nowhere.
 *
 * @param {Element} element
 */
function readElementBox(element) {
  const box = element.isConnected ? readDrawnBox(element) : null;

  return box && (box.width > 0 || box.height > 0) ? box : null;
}

/**
 * Where the anchor is now, and what it's in; null once it's out of the page, or drawn nowhere.
 *
 * @param {PopoverAnchor} anchor
 * @returns {{ box: DOMRect; inside: Element | null } | null}
 */
export function readAnchor(anchor) {
  if (typeof anchor === "function") {
    const place = anchor();

    // Its place in something gone would read as one by the window's corner.
    if (!place || (place.inside && !readElementBox(place.inside))) return null;

    return {
      box: new DOMRect(place.x, place.y, place.width ?? 0, place.height ?? 0),
      inside: place.inside ?? null
    };
  }

  if (anchor instanceof Range) {
    const holder = anchor.commonAncestorContainer;

    if (!holder.isConnected || anchor.getClientRects().length === 0) return null;

    return {
      box: anchor.getBoundingClientRect(),
      inside: holder instanceof Element ? holder : holder.parentElement
    };
  }

  const box = readElementBox(anchor);

  return box && { box, inside: anchor };
}

/**
 * What a popover stays within: an element, or a function giving a box in the window's pixels, or null
 * while there is none.
 *
 * @typedef {Element | (() => PopoverAnchorBox | null | undefined)} PopoverBoundary
 */

/**
 * The box to stay within; null with no boundary, or one with no box or no size.
 *
 * @param {PopoverBoundary | null | undefined} boundary
 */
export function readBoundary(boundary) {
  const box = boundary ? readAnchor(boundary)?.box : null;

  return box && box.width > 0 && box.height > 0 ? box : null;
}

/**
 * Calls `onmove` with each new place or size the boundary takes, until stopped. A panel growing
 * beside it fires no scroll or resize.
 *
 * @param {PopoverBoundary} boundary
 * @param {() => void} onmove
 */
export function followBoundary(boundary, onmove) {
  return followBox(() => readBoundary(boundary) ?? new DOMRect(), onmove);
}

/**
 * What hides the anchor past its own edges, such as a panel that scrolls, from the inside out.
 *
 * @param {Element | null} inside
 * @param {PopoverAnchor} anchor Never one of them: an element hides what's in it, not itself.
 */
function findClippers(inside, anchor) {
  /** @type {Element[]} */
  const clippers = [];
  let position = "static";

  for (let node = inside; node && node !== document.body; node = node.parentElement) {
    const style = getComputedStyle(node);

    // An absolute element runs past what's around it, up to the box it's placed against.
    if (position === "absolute" && style.position === "static") continue;

    if (node !== anchor && (style.overflowX !== "visible" || style.overflowY !== "visible")) {
      clippers.push(node);
    }

    position = style.position;

    if (position === "fixed") break;
  }

  return clippers;
}

/**
 * @param {DOMRect} box
 * @param {Element[]} clippers
 */
function isInView(box, clippers) {
  let left = 0;
  let top = 0;
  let right = window.innerWidth;
  let bottom = window.innerHeight;

  for (const clipper of clippers) {
    const view = clipper.getBoundingClientRect();

    left = Math.max(left, view.left);
    top = Math.max(top, view.top);
    right = Math.min(right, view.right);
    bottom = Math.min(bottom, view.bottom);
  }

  return box.right > left && box.left < right && box.bottom > top && box.top < bottom;
}

/**
 * Follows the anchor until stopped. `ongone` is called once, when it's out of the page, or unless
 * `staysOutOfView` says to go on following it, has gone out of view: one that opens out of view is
 * left to come into it, as a page scrolls to it.
 *
 * @param {PopoverAnchor} anchor
 * @param {{ onmove: () => void; ongone: () => void; staysOutOfView: () => boolean }} handlers
 * @returns {() => void}
 */
export function followAnchor(anchor, { onmove, ongone, staysOutOfView }) {
  /** @type {Element | null} */
  let clipped_in = null;
  /** @type {Element[]} */
  let clippers = [];
  let was_in_view = false;
  let is_gone = false;

  return followBox(() => {
    if (is_gone) return null;

    const place = readAnchor(anchor);

    if (place && place.inside !== clipped_in) {
      clipped_in = place.inside;
      clippers = findClippers(place.inside, anchor);
    }

    const is_in_view = place !== null && isInView(place.box, clippers);

    if (!place || (was_in_view && !is_in_view && !staysOutOfView())) {
      is_gone = true;
      ongone();
      return null;
    }

    was_in_view = is_in_view;

    return place.box;
  }, onmove);
}
