/**
 * Resolve the semantic table-cell width API to a CSS width value. The kit Table is `table-auto`, so
 * `content` maps to `1%`: under auto layout a width below the column's min-content resolves to
 * min-content, i.e. the column fits its content and never crushes below it.
 *
 * @param {import("./types.d.ts").TableColumnWidth} width
 * @returns {string | undefined}
 */
export function resolveTableColumnWidth(width) {
  if (width === "auto" || width === "fill") return undefined;
  if (width === "content") return "1%";

  return width;
}
