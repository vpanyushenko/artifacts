/**
 * Resolve the semantic table-cell wrapping API to Tailwind utilities. Normal wrapping preserves
 * word boundaries where possible; opaque values must explicitly opt into breaking anywhere.
 *
 * @param {import("./types.d.ts").TableColumnWrap | undefined} wrap
 * @returns {string}
 */
export function resolveTableColumnWrapClass(wrap) {
  if (wrap === "anywhere") return "whitespace-normal [overflow-wrap:anywhere]";
  if (wrap) return "whitespace-normal [overflow-wrap:break-word]";

  return "whitespace-nowrap";
}
