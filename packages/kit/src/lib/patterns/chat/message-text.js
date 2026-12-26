import {
  createParagraphGap,
  isFenceClose,
  isListItem,
  joinTerminalWrappedProse,
  joinWrappedListItems,
  PASTED_BLOCK_MIN_LINES,
  readParagraphKind,
  readPastedParagraphs
} from "../../utils/pasted-text.js";

export { PASTED_BLOCK_MIN_LINES };

// A fence opens on three or more backticks or tildes, and closes on a line of at least as many of
// the same, as Markdown has it.
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/;
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})\s*$/;

/**
 * One stretch of the message, where it starts and ends in it, and the lines a fence holds when it
 * is one.
 *
 * @typedef {{
 *   start: number;
 *   end: number;
 *   fenced_lines: string[] | null;
 *   language: string;
 *   is_code: boolean;
 * }} MessageStretch
 */

/**
 * Where a fence a list item holds starts and ends, never a paragraph's edge. @typedef {{ start:
 * number; end: number }} HeldFence
 */

/**
 * The message cut at its fences: each fence from its opening line to its closing one (or the
 * message's end, when it never closes) is one stretch, blank lines and all, and the text between
 * fences is another. A fence indented under a list item is that item's, as Markdown reads it: it
 * stays in the text, held whole so no blank line in it parts a paragraph.
 *
 * @param {string} text @returns {{ stretches: MessageStretch[]; held_fences: HeldFence[] }}
 */
function cutAtFences(text) {
  /** @type {MessageStretch[]} */
  const stretches = [];
  /** @type {HeldFence[]} */
  const held_fences = [];
  const lines = text.split("\n");
  let offset = 0;
  let text_start = 0;
  let index = 0;
  // Whether the lines so far are in a list item: its first line, then indented or blank ones.
  let is_in_list_item = false;

  // A fence closes on a line of its mark, at most three spaces in, or at any indent in a list item.
  /** @param {number} from @param {string} marker @param {boolean} is_in_item */
  function findClosingIndex(from, marker, is_in_item) {
    for (let candidate = from + 1; candidate < lines.length; candidate += 1) {
      const line = lines[candidate];

      if ((is_in_item || FENCE_CLOSE.test(line)) && isFenceClose(line, marker)) return candidate;
    }

    return lines.length;
  }

  /** @param {number} from @param {number} to */
  function measureLines(from, to) {
    return lines.slice(from, to + 1).reduce((length, line) => length + line.length + 1, 0);
  }

  while (index < lines.length) {
    const line = lines[index];
    const opening = line.match(FENCE_OPEN);

    if (opening && is_in_list_item && line.startsWith(" ")) {
      const closing_index = findClosingIndex(index, opening[1], true);
      const fence_length = measureLines(index, closing_index);

      held_fences.push({ start: offset, end: Math.min(text.length, offset + fence_length) });
      offset += fence_length;
      index = closing_index + 1;
      continue;
    }

    if (!opening) {
      if (isListItem(line)) is_in_list_item = true;
      else if (line.trim() && !line.startsWith(" ")) is_in_list_item = false;

      offset += line.length + 1;
      index += 1;
      continue;
    }

    is_in_list_item = false;

    const marker = opening[1];
    const language = line.slice(opening[0].length).trim();
    const closing_index = findClosingIndex(index, marker, false);
    const fence_end = Math.min(text.length, offset + measureLines(index, closing_index));

    if (offset > text_start) {
      stretches.push({
        start: text_start,
        end: offset,
        fenced_lines: null,
        language: "",
        is_code: false
      });
    }

    // Code, unless the fence is a composer's paste: tildes with no language.
    stretches.push({
      start: offset,
      end: fence_end,
      fenced_lines: lines.slice(index + 1, closing_index),
      language,
      is_code: marker[0] === "`" || Boolean(language)
    });

    offset = fence_end;
    text_start = fence_end;
    index = closing_index + 1;
  }

  if (text_start < text.length) {
    stretches.push({
      start: text_start,
      end: text.length,
      fenced_lines: null,
      language: "",
      is_code: false
    });
  }

  return { stretches, held_fences };
}

/**
 * The paragraphs of a stretch of text, each with where it starts and ends in the message.
 *
 * @param {string} text @param {MessageStretch} stretch @param {HeldFence[]} held_fences
 */
function readParagraphs(text, stretch, held_fences) {
  /** @type {{ start: number; end: number }[]} */
  const paragraphs = [];
  const gap = createParagraphGap();
  let start = stretch.start;

  gap.lastIndex = stretch.start;

  for (let match = gap.exec(text); match && match.index < stretch.end; match = gap.exec(text)) {
    const at = match.index;

    if (held_fences.some((fence) => at >= fence.start && at < fence.end)) continue;

    paragraphs.push({ start, end: match.index });
    start = match.index + match[0].length;
  }

  paragraphs.push({ start, end: stretch.end });

  // Less the line breaks a fence leaves on either side of the text beside it.
  for (const paragraph of paragraphs) {
    while (paragraph.start < paragraph.end && text[paragraph.start] === "\n") paragraph.start += 1;
    while (paragraph.end > paragraph.start && text[paragraph.end - 1] === "\n") paragraph.end -= 1;
  }

  return paragraphs.filter((paragraph) => text.slice(paragraph.start, paragraph.end).trim());
}

/**
 * @typedef {{ kind: "prose"; text: string; source: string }
 *   | { kind: "block"; lines: string[]; source: string; language: string; is_code: boolean }} MessageTextPart
 */

/**
 * A person's message as prose and blocks, in order, each with its source as typed. A fence of
 * backticks or tildes is a block from its opening line to its closing one, blank lines and all,
 * with the text before and after it as parts of their own: code under its language, unless it is a
 * composer's paste (tildes with no language). Without marked pastes, a paragraph of at least
 * PASTED_BLOCK_MIN_LINES lines that is not mostly a list is a block too: a message from a composer
 * that fences what was pasted (has_marked_pastes) has its pastes marked, so the rest of it is prose
 * however many lines it runs. Prose a terminal wrapped at its width and indented, and a list item
 * wrapped onto indented lines, are one line each, and read as one. Neighbouring prose paragraphs
 * stay one part.
 *
 * @param {string} text @param {{ has_marked_pastes?: boolean }} [options] @returns
 *   {MessageTextPart[]}
 */
export function splitMessageText(text, { has_marked_pastes = false } = {}) {
  /** @type {MessageTextPart[]} */
  const parts = [];
  // Where the last prose part started, for the source it covers as more paragraphs join it.
  let prose_start = 0;

  const { stretches, held_fences } = cutAtFences(text);

  for (const stretch of stretches) {
    if (stretch.fenced_lines) {
      parts.push({
        kind: "block",
        lines: stretch.fenced_lines,
        source: text.slice(stretch.start, stretch.end).replace(/\n$/, ""),
        language: stretch.language,
        is_code: stretch.is_code
      });

      continue;
    }

    const paragraphs = readParagraphs(text, stretch, held_fences);
    const paragraph_lines = paragraphs.map((paragraph) =>
      joinWrappedListItems(
        joinTerminalWrappedProse(text.slice(paragraph.start, paragraph.end).split("\n"))
      )
    );

    const is_pasted = has_marked_pastes
      ? paragraphs.map(() => false)
      : readPastedParagraphs(paragraph_lines.map((lines) => readParagraphKind(lines)));

    for (let index = 0; index < paragraphs.length; index += 1) {
      const paragraph = paragraphs[index];
      const source = text.slice(paragraph.start, paragraph.end);
      const joined_lines = paragraph_lines[index];
      const last = parts[parts.length - 1];

      if (is_pasted[index]) {
        // A paste runs on through the pasted paragraphs after it, the blank lines between kept.
        let last_index = index;

        while (is_pasted[last_index + 1]) last_index += 1;

        const block_source = text.slice(paragraph.start, paragraphs[last_index].end);

        parts.push({
          kind: "block",
          lines: block_source.split("\n"),
          source: block_source,
          language: "",
          is_code: false
        });

        index = last_index;
      } else if (last?.kind === "prose") {
        last.text += `\n\n${joined_lines.join("\n")}`;
        last.source = text.slice(prose_start, paragraph.end);
      } else {
        prose_start = paragraph.start;
        parts.push({ kind: "prose", text: joined_lines.join("\n"), source });
      }
    }
  }

  return parts;
}
