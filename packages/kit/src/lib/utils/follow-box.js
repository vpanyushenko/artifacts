/** @param {DOMRect} a @param {DOMRect} b */
function isSameBox(a, b) {
  return a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;
}

/**
 * Follows a box wherever it goes, looking once a frame until stopped: layout that moves it (lines
 * going in above it, a drag) fires no scroll or resize. `readBox` gives null while there is nowhere
 * to be, and `onmove` gets the first box and each one that differs from the last.
 *
 * @param {() => DOMRect | null} readBox
 * @param {(box: DOMRect) => void} onmove
 * @returns {() => void}
 */
export function followBox(readBox, onmove) {
  /** @type {DOMRect | null} */
  let placed_box = null;
  let frame = requestAnimationFrame(look);

  function look() {
    // Asked for first, so a stop from inside either call holds.
    frame = requestAnimationFrame(look);

    const box = readBox();

    if (!box || (placed_box && isSameBox(box, placed_box))) return;

    placed_box = box;
    onmove(box);
  }

  return () => cancelAnimationFrame(frame);
}

/**
 * Where an element is drawn: its own box, or for one with none of its own (`display: contents`),
 * the first box drawn in it. Null when nothing is drawn in that one.
 *
 * @param {Element} element
 * @param {Element} [skipped] Something in it that doesn't count, such as its own tooltip.
 * @returns {DOMRect | null}
 */
export function readDrawnBox(element, skipped) {
  if (getComputedStyle(element).display !== "contents") return element.getBoundingClientRect();

  for (const child of element.children) {
    if (child === skipped) continue;

    const box = readDrawnBox(child, skipped);

    if (box && (box.width > 0 || box.height > 0)) return box;
  }

  return null;
}
