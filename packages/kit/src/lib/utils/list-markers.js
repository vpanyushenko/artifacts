/**
 * What a copy's plain text gives before a list item's words.
 *
 * @typedef {{ item: HTMLLIElement; text: string }} CopiedMarker `text` is the marker the page draws
 *   before `item` (its number, or a dash for a bullet), after spaces as wide as the markers of the
 *   items it is nested in that the copy takes in too, so it lines up under their words.
 */

const BULLET_TYPES = new Set(["disc", "circle", "square"]);

/**
 * The markers a copy of `range` gives the list items whose start it takes in, in the page's order:
 * the browser draws them beside the words and leaves them out of its plain text. None for an item
 * the range starts in the middle of, a range inside one item, which copies its words alone, or a
 * list drawn without markers (a menu, a nav).
 *
 * @param {Range} range
 * @returns {CopiedMarker[]}
 */
export function readCopiedMarkers(range) {
  const common = range.commonAncestorContainer;
  const scope = common instanceof Element ? common : common.parentElement;

  if (!scope) return [];

  return Array.from(scope.getElementsByTagName("li")).flatMap((item) => {
    if (!range.intersectsNode(item) || !isStartedBy(range, item)) return [];

    const marker = readMarker(item);

    return marker ? [{ item, text: readIndent(item, common) + marker }] : [];
  });
}

/**
 * Whether `range` takes in some of the item's words, and none of them comes before it.
 *
 * @param {Range} range
 * @param {HTMLLIElement} item
 */
function isStartedBy(range, item) {
  const page = item.ownerDocument;
  const before = page.createRange();
  const words = page.createRange();

  // A start before the item's collapses this to it, reading nothing.
  before.setStart(item, 0);
  before.setEnd(range.startContainer, range.startOffset);

  if (before.toString().trim()) return false;

  words.selectNodeContents(item);

  if (range.compareBoundaryPoints(Range.END_TO_END, words) < 0) {
    words.setEnd(range.endContainer, range.endOffset);
  }

  return words.toString().trim() !== "";
}

/**
 * The marker the browser draws before the item, as text: its number counted from its list's start,
 * or a dash for a bullet; null where it draws none.
 *
 * @param {Element} item
 */
function readMarker(item) {
  const list = item.parentElement;
  const style = item.ownerDocument.defaultView?.getComputedStyle(item);

  if (!list || !style || style.display !== "list-item" || style.listStyleType === "none") {
    return null;
  }

  if (BULLET_TYPES.has(style.listStyleType)) return "- ";

  const items = Array.from(list.children).filter((child) => child.tagName === "LI");
  const start = list instanceof HTMLOListElement && list.hasAttribute("start") ? list.start : 1;

  return `${start + items.indexOf(item)}. `;
}

/**
 * Spaces as wide as the markers of the items `item` is nested in, inside what the copy takes in.
 *
 * @param {HTMLLIElement} item
 * @param {Node} common The copy's range's common ancestor: items around it are not in the copy.
 */
function readIndent(item, common) {
  let indent = "";

  for (
    let parent = item.parentElement?.closest("li");
    parent && parent !== common && common.contains(parent);
    parent = parent.parentElement?.closest("li")
  ) {
    indent += " ".repeat(readMarker(parent)?.length ?? 0);
  }

  return indent;
}
