import { readCopiedMarkers } from "./list-markers.js";

/**
 * A part of the page's selection that a copy gives as other text than the browser reads there: a
 * folded message as it was sent, a link Kit shortened as its full address, a file's chip as its
 * whole name.
 *
 * @typedef {{
 *   within: Range;
 *   text: string;
 *   chip?: HTMLElement;
 *   html?: string;
 *   is_text_only?: boolean;
 * }} CopiedPart
 *   `within` is the part of the page it stands for, which the copy takes in whole even where the
 *   selection only reaches into it. `html` is the markup the copy's HTML gives in place of the
 *   element `chip`, where its own would show it shortened. `is_text_only` leaves the copy without
 *   HTML, whose markup would show what the part hides (a fold's own words).
 */

/**
 * The part of `whole` that `range` takes in, empty where it takes in none of it.
 *
 * @param {Range} whole
 * @param {Range} range
 */
export function clipToRange(whole, range) {
  const clipped = whole.cloneRange();

  if (range.compareBoundaryPoints(Range.START_TO_START, whole) > 0) {
    clipped.setStart(range.startContainer, range.startOffset);
  }

  if (range.compareBoundaryPoints(Range.END_TO_END, whole) < 0) {
    clipped.setEnd(range.endContainer, range.endOffset);
  }

  return clipped;
}

/**
 * What copies differently on each page, each by the element it is inside, with how to read it then.
 *
 * @type {WeakMap<Document, Set<{ root: HTMLElement; read: (range: Range) => CopiedPart[] }>>}
 */
const readers_by_page = new WeakMap();

/**
 * How many listen to each page's copies, which the page's one listener serves.
 *
 * @type {WeakMap<Document, number>}
 */
const listener_counts = new WeakMap();

// The formatting a copy keeps around a selection made inside it, as the browser's own copy does.
const INLINE_MARKS = new Set(["A", "B", "CODE", "DEL", "EM", "I", "MARK", "S", "STRONG", "U"]);

// What a copy's HTML keeps of its elements' attributes: what they link to and show, and a table's
// shape. Classes, styles and Kit's own data mean nothing outside the page.
const KEPT_ATTRIBUTES = new Set(["href", "src", "alt", "colspan", "rowspan", "start"]);

/**
 * Lets a copy whose selection reaches inside `root` give the parts `read` finds there in place of
 * what the browser reads, whatever else the selection takes in: one listener on the page reads the
 * whole selection, as a drag across a transcript makes it, so a copy that starts outside `root`
 * still finds them. Words outside every part stay as the browser reads them.
 *
 * @param {HTMLElement} root
 * @param {(range: Range) => CopiedPart[]} read The parts inside `root` the selection's range
 *   reaches, in any order; none leaves the copy to the browser.
 * @returns {() => void} Stops it.
 */
export function copySelectionParts(root, read) {
  const page = root.ownerDocument;
  const readers = readers_by_page.get(page) ?? new Set();
  const reader = { root, read };
  const stop = listenToPageCopy(page);

  readers_by_page.set(page, readers);
  readers.add(reader);

  return () => {
    readers.delete(reader);
    stop();
  };
}

/**
 * Gives the page's copies Kit's plain text: each list item the selection starts with the number or
 * dash the page draws before it, which the browser's own copy leaves out, and each part a reader
 * gave copySelectionParts. KeyObserver listens for every app, so prose copies the same way in a
 * message, a docs page or a guide.
 *
 * @param {Document} page
 * @returns {() => void} Stops it.
 */
export function listenToPageCopy(page) {
  const count = listener_counts.get(page) ?? 0;
  let is_stopped = false;

  if (count === 0) page.addEventListener("copy", copyPageSelection);

  listener_counts.set(page, count + 1);

  return () => {
    if (is_stopped) return;

    const left = (listener_counts.get(page) ?? 1) - 1;

    is_stopped = true;
    listener_counts.set(page, left);

    if (left === 0) page.removeEventListener("copy", copyPageSelection);
  };
}

/**
 * The page's copy, when its selection starts a list item or reaches a part that copies differently:
 * the selection's text as the browser reads it with each item's marker before its words and each
 * part's text in its place, and its markup without what only the page draws, unless a part has none
 * to give.
 *
 * @param {ClipboardEvent} event
 */
function copyPageSelection(event) {
  const page = /** @type {Document} */ (event.currentTarget);
  const readers = readers_by_page.get(page) ?? new Set();
  const selection = page.getSelection();

  if (event.defaultPrevented || !event.clipboardData) return;
  if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return;

  const range = selection.getRangeAt(0);
  const parts = keepOutermost(
    Array.from(readers).flatMap(({ root, read }) =>
      root.isConnected && range.intersectsNode(root) ? read(range) : []
    )
  );

  // A part that holds a whole item gives its own text for it: a folded message as sent has its
  // list's markers as typed.
  const markers = readCopiedMarkers(range).filter(
    ({ item }) => !parts.some(({ within }) => isWithin(item, within))
  );

  if (parts.length === 0 && markers.length === 0) return;

  const reach = range.cloneRange();

  for (const { within } of parts) {
    if (within.compareBoundaryPoints(Range.START_TO_START, reach) < 0) {
      reach.setStart(within.startContainer, within.startOffset);
    }

    if (within.compareBoundaryPoints(Range.END_TO_END, reach) > 0) {
      reach.setEnd(within.endContainer, within.endOffset);
    }
  }

  const text = spliceParts(selection, reach, { parts, markers });

  if (text === null) return;

  event.preventDefault();
  event.clipboardData.setData("text/plain", text);

  if (!parts.some((part) => part.is_text_only)) {
    event.clipboardData.setData("text/html", readCopiedHtml(reach, parts));
  }
}

/**
 * Whether `range` holds the whole of `node`.
 *
 * @param {Node} node
 * @param {Range} range
 */
function isWithin(node, range) {
  const whole = node.ownerDocument?.createRange();

  if (!whole) return false;

  whole.selectNode(node);

  return (
    range.compareBoundaryPoints(Range.START_TO_START, whole) <= 0 &&
    range.compareBoundaryPoints(Range.END_TO_END, whole) >= 0
  );
}

/**
 * The parts in the page's order, each one inside another left out: a folded message's text as sent
 * already holds the links in it.
 *
 * @param {CopiedPart[]} parts
 */
function keepOutermost(parts) {
  const sorted = [...parts].sort(
    (a, b) =>
      a.within.compareBoundaryPoints(Range.START_TO_START, b.within) ||
      b.within.compareBoundaryPoints(Range.END_TO_END, a.within)
  );

  /** @type {CopiedPart[]} */
  const kept = [];

  for (const part of sorted) {
    const last = kept[kept.length - 1];

    if (last && part.within.compareBoundaryPoints(Range.END_TO_START, last.within) < 0) continue;

    kept.push(part);
  }

  return kept;
}

/**
 * The text of `range` as the browser reads it, each marker before its item's words and each part's
 * own text in place of what it shows: text outside them kept, unless it is only the space around
 * them. Null when a part can't be found in the whole (the browser's copy stands then). Reads where
 * each stands by selecting up to it a moment, and puts the selection back as it was, its direction
 * too, before the page draws again.
 *
 * @param {Selection} selection
 * @param {Range} range The selection's range, reaching every part whole.
 * @param {{ parts: CopiedPart[]; markers: import("./list-markers.js").CopiedMarker[] }} edits The
 *   parts in the page's order, none inside another, and the markers of items no part holds.
 */
function spliceParts(selection, range, { parts, markers }) {
  const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
  const original = selection.getRangeAt(0).cloneRange();
  /** @param {Range} part */
  const readText = (part) => {
    selection.removeAllRanges();
    selection.addRange(part);

    return selection.toString();
  };

  /** @param {Range} edit */
  const readLengthTo = (edit) => {
    const up_to = range.cloneRange();

    up_to.setEnd(edit.startContainer, edit.startOffset);

    return readText(up_to).length;
  };

  const edits = [
    ...parts.map((part) => ({ start: part.within, part, marker: null })),
    ...markers.map((marker) => {
      const start = range.cloneRange();

      start.setStart(marker.item, 0);
      start.collapse(true);

      return { start, part: null, marker };
    })
  ].sort(
    // A part can start where its item does (a file's chip first in it): the marker goes before it.
    (a, b) =>
      a.start.compareBoundaryPoints(Range.START_TO_START, b.start) ||
      Number(Boolean(b.marker)) - Number(Boolean(a.marker))
  );

  try {
    const whole = readText(range);
    const pieces = [];
    let from = 0;

    for (const { start, part, marker } of edits) {
      if (marker) {
        // The text up to the item can end before the line break the whole reads there.
        let at = Math.max(readLengthTo(start), from);

        while (at < whole.length && /\s/.test(whole[at])) at += 1;

        pieces.push(whole.slice(from, at), marker.text);
        from = at;
        continue;
      }

      if (!part) continue;

      // The browser may read a newline at the part's edge that the whole reads as the gap between.
      const shown = readText(part.within).trim();
      // The part is found where it stands, by what the selection reads up to it: its words may stand
      // earlier too, quoted in a message before it.
      const at = shown ? indexNear(whole, shown, from, readLengthTo(part.within)) : -1;

      if (at < 0) return null;

      pieces.push(whole.slice(from, at), part.text);
      from = at + shown.length;
    }

    pieces.push(whole.slice(from));

    // Only the space around the parts: the copy is the parts alone, as one message's was.
    if (!pieces[0].trim()) pieces[0] = "";
    if (!pieces[pieces.length - 1].trim()) pieces[pieces.length - 1] = "";

    return pieces.map((piece, index) => (index % 2 ? piece : piece.replace(/ /g, " "))).join("");
  } finally {
    if (anchorNode && focusNode) {
      selection.setBaseAndExtent(anchorNode, anchorOffset, focusNode, focusOffset);
    } else {
      selection.removeAllRanges();
      selection.addRange(original);
    }
  }
}

/**
 * Where `part` stands in `whole`, at or after `from`, of all the places it does the nearest to
 * `near`; -1 where it stands nowhere.
 *
 * @param {string} whole
 * @param {string} part
 * @param {number} from
 * @param {number} near
 */
function indexNear(whole, part, from, near) {
  let nearest = -1;

  for (let at = whole.indexOf(part, from); at >= 0; at = whole.indexOf(part, at + 1)) {
    if (nearest >= 0 && Math.abs(at - near) >= Math.abs(nearest - near)) break;

    nearest = at;
  }

  return nearest;
}

/**
 * The markup of `range` as a copy gives it: inside the formatting the selection starts and ends in,
 * without what only the page draws (an icon, what is hidden) or any of its attributes but those
 * KEPT_ATTRIBUTES names, each part's chip that has markup of its own given as that.
 *
 * @param {Range} range
 * @param {CopiedPart[]} parts
 */
function readCopiedHtml(range, parts) {
  const page = range.startContainer.ownerDocument ?? document;
  const holder = page.createElement("div");
  const replaced = parts.filter((part) => part.chip && part.html !== undefined);

  // Each such chip is marked a moment, so its copy is found among the cloned nodes.
  replaced.forEach((part, index) => part.chip?.setAttribute("data-copy-part", String(index)));

  try {
    holder.append(range.cloneContents());
  } finally {
    for (const part of replaced) part.chip?.removeAttribute("data-copy-part");
  }

  // Items selected alone keep their list around them, so a rich paste numbers them from its start.
  if (["OL", "UL"].includes(range.commonAncestorContainer.nodeName)) {
    const list = /** @type {Element} */ (range.commonAncestorContainer.cloneNode(false));

    list.append(...Array.from(holder.childNodes));
    holder.append(list);
  }

  for (const element of Array.from(holder.querySelectorAll("[data-copy-part]"))) {
    const markup = page.createElement("template");

    markup.innerHTML = replaced[Number(element.getAttribute("data-copy-part"))]?.html ?? "";
    element.replaceWith(markup.content);
  }

  for (
    let node = /** @type {Node | null} */ (range.commonAncestorContainer);
    node;
    node = node.parentNode
  ) {
    if (!(node instanceof Element) || !INLINE_MARKS.has(node.tagName)) continue;

    const mark = /** @type {Element} */ (node.cloneNode(false));

    mark.append(...Array.from(holder.childNodes));
    holder.append(mark);
  }

  for (const element of Array.from(
    holder.querySelectorAll('[aria-hidden="true"], [hidden], img[alt=""]')
  )) {
    element.remove();
  }

  // The page's own comments (a framework's markers) say nothing outside it.
  const comments = page.createTreeWalker(holder, NodeFilter.SHOW_COMMENT);
  /** @type {Node[]} */
  const comment_nodes = [];

  for (let comment = comments.nextNode(); comment; comment = comments.nextNode()) {
    comment_nodes.push(comment);
  }

  for (const comment of comment_nodes) comment.parentNode?.removeChild(comment);

  for (const element of Array.from(holder.querySelectorAll("*"))) {
    for (const { name } of Array.from(element.attributes)) {
      if (!KEPT_ATTRIBUTES.has(name)) element.removeAttribute(name);
    }
  }

  // A span without its classes says nothing: its words stand in its place.
  for (const span of Array.from(holder.querySelectorAll("span"))) {
    span.replaceWith(...Array.from(span.childNodes));
  }

  return holder.innerHTML;
}
