/** @typedef {{ node: Element; offset: number; width: number; height: number }} PlacePart */

// A part taller than this share of the view is looked inside, so a long section holds the row being
// read rather than its own top.
const WHOLE_PART_SHARE = 0.5;
const SCROLL_SETTLE_MS = 150;

/** @param {Element} element */
function hasBox(element) {
  const box = element.getBoundingClientRect();

  return box.width > 0 || box.height > 0;
}

/**
 * An element's children, those of a `display: contents` wrapper in the wrapper's place.
 *
 * @param {Element} element
 * @returns {Element[]}
 */
function listParts(element) {
  return Array.from(element.children).flatMap((child) => {
    if (hasBox(child)) return [child];

    return getComputedStyle(child).display === "contents" ? listParts(child) : [];
  });
}

/** @param {Element} element Whether it stays where it is as the rest scrolls, such as a sticky header. */
function isPinned(element) {
  return ["sticky", "fixed", "absolute"].includes(getComputedStyle(element).position);
}

/** @param {Element} scroller */
function readViewTop(scroller) {
  return scroller.getBoundingClientRect().top + scroller.clientTop;
}

/**
 * What stands at the top of a scroller's view, from the outermost part to the row being read, to put
 * back with `restorePlace` once what's around it has changed.
 *
 * @param {Element} scroller
 * @param {Element} [content] What holds the parts, when that isn't the scroller itself.
 * @returns {PlacePart[]}
 */
export function readPlace(scroller, content = scroller) {
  const view_top = readViewTop(scroller);
  /** @type {PlacePart[]} */
  const place = [];
  let around = content;

  for (;;) {
    const node = listParts(around).find(
      (part) => part.getBoundingClientRect().bottom > view_top + 1 && !isPinned(part)
    );

    if (!node) return place;

    const box = node.getBoundingClientRect();

    place.push({ node, offset: box.top - view_top, width: box.width, height: box.height });

    if (box.height <= scroller.clientHeight * WHOLE_PART_SHARE) return place;

    around = node;
  }
}

/**
 * Scrolls so the innermost part of the place still in the page stands where it stood. One cut by the
 * top of the view keeps the same share of itself above it once a new width has wrapped it anew, and
 * its own top in place when it only grew.
 *
 * @param {Element} scroller
 * @param {PlacePart[]} place
 * @returns {boolean} Whether it scrolled.
 */
export function restorePlace(scroller, place) {
  const part = place.filter(({ node }) => node.isConnected && hasBox(node)).pop();

  if (!part) return false;

  const box = part.node.getBoundingClientRect();
  const has_wrapped_anew = box.width !== part.width;
  const offset =
    part.offset < 0 && has_wrapped_anew ? (part.offset / part.height) * box.height : part.offset;

  const shift = box.top - readViewTop(scroller) - offset;

  if (shift === 0) return false;

  scroller.scrollTop += shift;

  return true;
}

/**
 * Keeps the row being read in place as the scroller's width changes and its rows wrap anew. At its
 * very top it stays there, and at its very end it stays at the end. The row is the one at the top of
 * the view when a scroll last came to rest, so a width change mid-scroll goes back to it.
 *
 * @param {Element} scroller
 */
export function keepReadingPlace(scroller) {
  let width = scroller.clientWidth;
  /** @type {"top" | "end" | PlacePart[]} */
  let place = "top";
  // Where the last restore left it: its own scroll event is no move of the reader's, so a window
  // dragged narrower goes on from the same place instead of adding up each step's rounding.
  /** @type {number | null} */
  let restored_top = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let settle_timer;

  function notePlace() {
    if (scroller.scrollTop < 1) place = "top";
    else if (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop < 1) place = "end";
    else place = readPlace(scroller);
  }

  function onscroll() {
    if (scroller.scrollTop === restored_top) return;

    restored_top = null;
    clearTimeout(settle_timer);
    settle_timer = setTimeout(notePlace, SCROLL_SETTLE_MS);
  }

  const observer = new ResizeObserver(() => {
    const is_hidden = scroller.clientWidth === 0;

    if (is_hidden || scroller.clientWidth === width) return;

    width = scroller.clientWidth;

    if (place === "top") return;

    // The browser scrolls by itself as the width changes, to hold its own anchor or to stay within a
    // shorter page, and that is heard before this: never the place to settle on.
    clearTimeout(settle_timer);

    if (place === "end") scroller.scrollTop = scroller.scrollHeight;
    else restorePlace(scroller, place);

    restored_top = scroller.scrollTop;
  });

  observer.observe(scroller);
  scroller.addEventListener("scroll", onscroll, { passive: true });

  return () => {
    observer.disconnect();
    scroller.removeEventListener("scroll", onscroll);
    clearTimeout(settle_timer);
  };
}
