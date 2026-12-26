import { escapeRichHtml } from "../../utils/rich-text.js";
import { clipToRange, copySelectionParts } from "../../utils/selection-copy.js";

/**
 * @typedef {{
 *   text: string;
 *   parts: { kind: string; source?: string }[];
 *   proseElements: (Element | undefined)[];
 * }} SentMessage
 *   A message's text as sent, its parts as splitMessageText gives them, and each prose part's element
 *   at the part's index.
 */

/**
 * Lets a copy that reaches `root`'s fold give the message as it was sent, whatever else the
 * selection takes in with it, as copySelectionParts reads the page's selection: a copy that starts
 * in the message before still finds this one. The words outside every folded message stay as the
 * page copies them. The copy is plain text then: the fold's markup would show its own words.
 *
 * @param {HTMLElement} root The message's element.
 * @param {() => SentMessage | null} read The message as it is now, or null to leave its copy to the
 *   browser (content an app rendered itself).
 * @returns {() => void} Stops it.
 */
export function copyMessageAsSent(root, read) {
  return copySelectionParts(root, (range) => {
    const message = read();
    const within = message && clipToElement(range, root);
    const sent = within && readCopiedMessage(within, { root, ...message });

    return within && sent !== null ? [{ within, text: sent, is_text_only: true }] : [];
  });
}

/**
 * Lets a copy over a file's chip inside `root` (a message's renderFileChip) give the file's whole
 * name, which the chip shortens, though the selection takes in only part of it, on the line of the
 * words around it.
 *
 * @param {HTMLElement} root
 * @returns {() => void} Stops it.
 */
export function copyFileChipNames(root) {
  return copySelectionParts(root, (range) =>
    Array.from(root.querySelectorAll("[data-chat-file-chip]")).flatMap((chip) => {
      if (!(chip instanceof HTMLElement) || !range.intersectsNode(chip)) return [];

      const within = chip.ownerDocument.createRange();

      within.selectNode(chip);

      if (!clipToRange(within, range).toString().trim()) return [];

      const name = chip.dataset.label ?? "";

      return [{ within, text: name, chip, html: escapeRichHtml(name) }];
    })
  );
}

/**
 * What a copy over a chat message gives, as copyMessageAsSent reads its part of the selection: null
 * for the browser's own copy, or the message as it was sent.
 *
 * The browser copies what shows, which inside one part's words, or inside a block's lines, is just
 * what was selected. A selection that reaches the fold (a prose part's Show more, a code or pasted
 * block, whose header counts its lines and which, closed, draws only its first ones) gives every
 * part it reaches whole and as typed, from the first one's start in the text to the last one's
 * end.
 *
 * @param {Range} within The selection's part inside the message.
 * @param {SentMessage & { root: HTMLElement }} message The message's element, and the message.
 * @returns {string | null}
 */
function readCopiedMessage(within, { root, text, parts, proseElements }) {
  const children = Array.from(root.children);
  const folds = children.filter((child) => !proseElements.includes(child));
  const is_in_lines = folds.some((fold) =>
    Array.from(fold.querySelectorAll("pre")).some(
      (lines) => lines.contains(within.startContainer) && lines.contains(within.endContainer)
    )
  );

  if (is_in_lines || !folds.some((fold) => within.intersectsNode(fold))) return null;

  const spans = readSpans(text, parts);

  if (!spans) return null;

  const reached = readPartElements(children, parts, proseElements).flatMap((elements, index) =>
    elements.some((element) => within.intersectsNode(element)) ? [index] : []
  );

  if (reached.length === 0) return null;

  return text.slice(spans[reached[0]].start, spans[reached[reached.length - 1]].end);
}

/**
 * The part of `range` inside `element`, which it reaches.
 *
 * @param {Range} range
 * @param {HTMLElement} element
 */
function clipToElement(range, element) {
  const whole = element.ownerDocument.createRange();
  const clipped = range.cloneRange();

  whole.selectNodeContents(element);

  if (range.compareBoundaryPoints(Range.START_TO_START, whole) < 0) clipped.setStart(element, 0);
  if (range.compareBoundaryPoints(Range.END_TO_END, whole) > 0) {
    clipped.setEnd(element, element.childNodes.length);
  }

  return clipped;
}

/**
 * Where each part stands in the text, found in order, or null when one is not there as typed.
 *
 * @param {string} text
 * @param {{ source?: string }[]} parts
 */
function readSpans(text, parts) {
  /** @type {{ start: number; end: number }[]} */
  const spans = [];
  let from = 0;

  for (const part of parts) {
    const start = part.source === undefined ? -1 : text.indexOf(part.source, from);

    if (part.source === undefined || start < 0) return null;

    spans.push({ start, end: start + part.source.length });
    from = start + part.source.length;
  }

  return spans;
}

/**
 * Each part's elements among the message's, in order: a prose part's words and its Show more, and a
 * block's box.
 *
 * @param {Element[]} children
 * @param {{ kind: string }[]} parts
 * @param {(Element | undefined)[]} prose_elements
 */
function readPartElements(children, parts, prose_elements) {
  /** @type {Element[][]} */
  const elements = parts.map(() => []);
  let index = -1;

  for (const child of children) {
    const prose_index = prose_elements.indexOf(child);

    if (prose_index >= 0) {
      index = prose_index;
    } else if (child.matches("[data-chat-code-block], [data-chat-pasted-block]")) {
      const after = index;

      index = parts.findIndex((part, at) => at > after && part.kind === "block");
    }

    if (index >= 0) elements[index].push(child);
  }

  return elements;
}
