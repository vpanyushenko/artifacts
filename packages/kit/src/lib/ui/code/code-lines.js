// A line too long for the block's width wraps onto the next, breaking anywhere (a long address or
// path too) and keeping its leading spaces, so a block never scrolls sideways.
export const CODE_LINES_WRAP_CLASSES = "whitespace-pre-wrap [overflow-wrap:anywhere]";

/**
 * An app's highlighted lines for a block, or null to draw it plain: there must be one line of
 * markup for each line of the text, since a preview draws only its first ones.
 *
 * @param {string} text
 * @param {string[] | null | undefined} lines
 * @returns {string[] | null}
 */
export function readHighlightedLines(text, lines) {
  if (!lines || lines.length !== text.split("\n").length) return null;

  return lines;
}
