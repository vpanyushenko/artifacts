/**
 * Decide what a click on a clickable-but-selectable table row should do, so cell text stays
 * highlightable + copyable instead of being swallowed by a row link. Pair it with a `<TableRow>`
 * that has `onclick` (no `href`) and `class="cursor-pointer select-text"`, so its `<TableCell>`s
 * render plain selectable text rather than the per-cell `<a>` overlay.
 *
 * Returns:
 *
 * - `"ignore"` while the user is selecting text, or clicking an interactive child (button / input /
 *   link / select / textarea / label) — let their own handler run.
 * - `"newtab"` for Cmd/Ctrl/middle-click.
 * - `"navigate"` otherwise.
 *
 * The caller owns the actual navigation (e.g. SvelteKit `goto` / `window.open`), keeping this
 * helper framework-free. Trade-off vs the `href` anchor mode: no SvelteKit hover-preload and no
 * native right-click "open in new tab".
 *
 * @param {MouseEvent} e
 * @returns {"navigate" | "newtab" | "ignore"}
 */
export function resolveRowClick(e) {
  if (
    e.target instanceof Element &&
    e.target.closest("a, button, input, select, textarea, label")
  ) {
    return "ignore";
  }

  if (window.getSelection()?.toString()) return "ignore";
  if (e.metaKey || e.ctrlKey || e.button === 1) return "newtab";

  return "navigate";
}
