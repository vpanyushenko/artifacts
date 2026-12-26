/**
 * Resolve a semantic column alignment to Tailwind utilities. Returns an empty string for an unset
 * alignment so the caller can safely interpolate it into a class list.
 *
 * `text-*` aligns inline content (text, inline chips). Block/flex children (a Button, a
 * DropdownWrapper) ignore text-align, so the child auto-margins push them to the same edge. Each
 * case sets BOTH `ml` and `mr` explicitly (never the `mx` shorthand) so an explicit per-cell
 * `align` fully re-specifies both sides and tailwind-merge cleanly overrides an inherited column
 * alignment for block children too.
 *
 * @param {import("./types.d.ts").TableColumnAlign | undefined} align
 * @returns {string}
 */
export function resolveTableColumnAlignClass(align) {
  if (align === "left") return "text-left [&>*]:ml-0 [&>*]:mr-0";
  if (align === "right") return "text-right [&>*]:ml-auto [&>*]:mr-0";
  if (align === "center") return "text-center [&>*]:ml-auto [&>*]:mr-auto";

  return "";
}
