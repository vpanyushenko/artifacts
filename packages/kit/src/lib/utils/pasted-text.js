// What reads as pasted rather than typed, shared by the composer that marks a paste and the message
// that guesses one in older text.

// A paragraph with this many hard line breaks reads as pasted text (logs, code, a stack trace):
// prose wraps on its own, so its paragraphs have few.
export const PASTED_BLOCK_MIN_LINES = 6;

// A list breaks its lines too, but a person typed it.
const LIST_ITEM = /^\s*(?:[-*•]|\d+[.)])\s+\S/;
// A line run on from the one above, indented, as a terminal wraps a long list item.
const WRAPPED_LINE = /^\s+\S/;
// A fence a list item holds, indented under it, and the line that closes it at any indent.
const ITEM_FENCE_OPEN = /^\s+(`{3,}|~{3,})/;
const ITEM_FENCE_CLOSE = /^\s*(`{3,}|~{3,})\s*$/;
// Prose a terminal cut at its width: the lines after the first carry the indent the terminal gave
// them, and every line but the last runs nearly as wide as the widest, which is at least
// TERMINAL_WRAP_MIN_WIDTH. Code and a stack trace, whose lines differ in length, never read so.
const TERMINAL_INDENT = /^( {1,4})\S/;
const TERMINAL_WRAP_MIN_WIDTH = 60;
const TERMINAL_WRAP_FILL = 0.8;

/**
 * Where a text's paragraphs part: a blank line, or a line holding only spaces, as a terminal's copy
 * leaves between paragraphs. A new pattern each time, as a global one keeps its place.
 */
export function createParagraphGap() {
  return /\n(?:[ \t]*\n)+/g;
}

/**
 * A paragraph's lines with a terminal's wrapping undone: prose the terminal cut at its width, its
 * following lines indented, is the one line it was written as. Other lines come back as they were.
 *
 * @param {string[]} lines
 */
export function joinTerminalWrappedProse(lines) {
  if (lines.length < 2) return lines;

  const indent = lines[1].match(TERMINAL_INDENT)?.[1];

  if (!indent) return lines;

  const is_run_on = lines
    .slice(1)
    .every(
      (line) =>
        line.startsWith(indent) && /^\S/.test(line.slice(indent.length)) && !LIST_ITEM.test(line)
    );

  const widths = lines.map((line) => line.trim().length);
  const widest = Math.max(...widths);
  const is_cut_at_width =
    widest >= TERMINAL_WRAP_MIN_WIDTH &&
    widths.slice(0, -1).every((width) => width >= widest * TERMINAL_WRAP_FILL);

  if (!is_run_on || !is_cut_at_width) return lines;

  return [lines.map((line) => line.trim()).join(" ")];
}

/** @param {string} line */
export function isListItem(line) {
  return LIST_ITEM.test(line);
}

/**
 * Whether a fence closes on this line: the same mark as the one that opened it, at least as long.
 *
 * @param {string} line
 * @param {string} marker
 */
export function isFenceClose(line, marker) {
  const closing = line.match(ITEM_FENCE_CLOSE);

  return (
    Boolean(closing) && closing?.[1][0] === marker[0] && (closing?.[1].length ?? 0) >= marker.length
  );
}

/**
 * The lines with each list item whole: the indented lines it was wrapped onto (copied out of a
 * terminal) join it, a space apart, and a fence indented under it stays in it line by line.
 *
 * @param {string[]} lines
 */
export function joinWrappedListItems(lines) {
  /** @type {string[]} */
  const joined_lines = [];
  let is_in_item = false;
  // The mark of a fence the item holds, open until a line closes it.
  let item_fence = "";

  for (const line of lines) {
    if (item_fence) {
      joined_lines[joined_lines.length - 1] += `\n${line}`;

      if (isFenceClose(line, item_fence)) item_fence = "";

      continue;
    }

    const item_fence_opening = is_in_item ? line.match(ITEM_FENCE_OPEN) : null;

    if (item_fence_opening) {
      item_fence = item_fence_opening[1];
      joined_lines[joined_lines.length - 1] += `\n${line}`;
    } else if (LIST_ITEM.test(line)) {
      is_in_item = true;
      joined_lines.push(line);
    } else if (is_in_item && WRAPPED_LINE.test(line)) {
      joined_lines[joined_lines.length - 1] += ` ${line.trim()}`;
    } else {
      is_in_item = false;
      joined_lines.push(line);
    }
  }

  return joined_lines;
}

/**
 * Whether lines, each list item whole, read as pasted: at least PASTED_BLOCK_MIN_LINES of them, and
 * not mostly a list, which a person types.
 *
 * @param {string[]} joined_lines
 */
export function isPastedLines(joined_lines) {
  const list_count = joined_lines.filter((line) => LIST_ITEM.test(line)).length;

  return joined_lines.length >= PASTED_BLOCK_MIN_LINES && list_count * 2 <= joined_lines.length;
}

// Marks of a terminal, a program's output or code, never of a sentence a person wrote: a chained or
// piped shell command, a redirect, a numbered code gutter, a stack frame, a test runner's verdict.
const TERMINAL_LINE_MARKS = [
  /\s(?:&&|\|\|)\s/,
  /\s\|\s+[a-z]/,
  /\d>&\d/,
  /^\s*\d+\s+\|(?:\s|$)/,
  /^\s+at\s+\S/,
  /^\s*\((?:fail|pass|skip|todo)\)/
];

// The end of a sentence, a closing quote or bracket allowed after it.
const SENTENCE_END = /[.!?:;,]["'”’)\]]*$/;
// A fence of three or more backticks or tildes opening or closing a code block.
const WRITTEN_FENCE = /^ {0,3}(?:`{3,}|~{3,})/;

/**
 * What one paragraph reads as, its lines each list item whole: "pasted" (a log, code, a stack
 * trace: enough lines, or a line that is a terminal's rather than a sentence), "prose" (every line
 * ends a sentence or is a list item, as a person types), or "loose" (neither, such as a test run's
 * closing counts), which belongs to a pasted paragraph beside it.
 *
 * @param {string[]} joined_lines
 * @returns {"pasted" | "prose" | "loose"}
 */
export function readParagraphKind(joined_lines) {
  // A fence written out is markdown's own block, kept as the code it fences.
  if (joined_lines.some((line) => WRITTEN_FENCE.test(line))) return "prose";
  if (isPastedLines(joined_lines)) return "pasted";

  // A list item is typed, whatever command it names.
  const is_terminal = joined_lines.some(
    (line) =>
      !isListItem(line) &&
      !SENTENCE_END.test(line.trimEnd()) &&
      TERMINAL_LINE_MARKS.some((mark) => mark.test(line))
  );

  if (is_terminal) return "pasted";

  const is_typed = joined_lines.every(
    (line) => isListItem(line) || SENTENCE_END.test(line.trimEnd())
  );

  return is_typed ? "prose" : "loose";
}

/**
 * Which paragraphs read as pasted: the pasted ones, and the loose ones next to them, so one log
 * broken by blank lines reads as one paste. Prose between two pastes keeps them apart.
 *
 * @param {("pasted" | "prose" | "loose")[]} kinds
 */
export function readPastedParagraphs(kinds) {
  const is_pasted = kinds.map((kind) => kind === "pasted");

  for (let index = 1; index < kinds.length; index += 1) {
    if (kinds[index] === "loose" && is_pasted[index - 1]) is_pasted[index] = true;
  }

  for (let index = kinds.length - 2; index >= 0; index -= 1) {
    if (kinds[index] === "loose" && is_pasted[index + 1]) is_pasted[index] = true;
  }

  return is_pasted;
}

/**
 * Where each paragraph of a text starts and ends, the gaps between them left out.
 *
 * @param {string} text
 * @returns {{ start: number; end: number }[]}
 */
export function readParagraphRanges(text) {
  /** @type {{ start: number; end: number }[]} */
  const ranges = [];
  const gap = createParagraphGap();
  let start = 0;

  for (let match = gap.exec(text); match; match = gap.exec(text)) {
    ranges.push({ start, end: match.index });
    start = match.index + match[0].length;
  }

  ranges.push({ start, end: text.length });

  return ranges;
}
