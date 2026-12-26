import { getContext as get, setContext } from "svelte";
import { SIDEBAR_WIDTH_REM } from "./width.enums.js";

/**
 * @typedef {{
 *   just_mounted: boolean;
 *   is_mobile?: boolean;
 *   sidebar_width?: string;
 *   right_sidebar_width?: string;
 *   sidebar_pushes_nav?: boolean;
 *   right_sidebar_pushes_nav?: boolean;
 *   has_nav_wrapper?: boolean;
 * }} LayoutContext
 */

/** @param {Partial<LayoutContext>} initial */
export function initContext(initial) {
  /** @type {LayoutContext} */
  const ctx = $state({ just_mounted: false, ...initial });

  setContext("layout_context", ctx);
  return ctx;
}

/** @returns {LayoutContext} */
export function getContext() {
  return get("layout_context");
}

/**
 * The scale-neutralized width of each open panel, or 0px for a hidden one. Content pads by both and
 * the nav shifts by the ones that push it. A width is only set once a sidebar wrapper registers it,
 * so a page without that panel gets 0px even though LayoutRoot marks both panels present.
 *
 * @param {LayoutContext} context
 * @param {{
 *   showSidebar: boolean;
 *   hasSidebar: boolean;
 *   showRightSidebar: boolean;
 *   hasRightSidebar: boolean;
 * }} shell
 * @returns {{ left: string; right: string }}
 */
export function resolvePanelOffsets(context, shell) {
  const left =
    shell.showSidebar && shell.hasSidebar && context.sidebar_width
      ? `calc(${SIDEBAR_WIDTH_REM[context.sidebar_width] ?? "18rem"} / var(--ui-scale-effective, 1))`
      : "0px";

  const right =
    shell.showRightSidebar && shell.hasRightSidebar && context.right_sidebar_width
      ? `calc(${SIDEBAR_WIDTH_REM[context.right_sidebar_width] ?? "24rem"} / var(--ui-scale-effective, 1))`
      : "0px";

  return { left, right };
}

/**
 * @typedef {{ id: string; width: number; stretch: boolean; visible: boolean }} ColumnEntry
 *
 * @typedef {{
 *   set: (id: string, entry: Omit<ColumnEntry, "id">) => void;
 *   remove: (id: string) => void;
 *   span: (id: string) => number;
 * }} ColumnGrid
 */

/**
 * Per-Container registry so a visible Column can absorb the col-span freed by a hidden sibling.
 * Created by Container, consumed by its child Columns.
 *
 * @returns {ColumnGrid}
 */
export function initColumnGrid() {
  /** @type {ColumnEntry[]} */
  const columns = $state([]);

  /** @type {ColumnGrid} */
  const grid = {
    set(id, entry) {
      const col = columns.find((c) => c.id === id);

      if (col) Object.assign(col, entry);
      else columns.push({ id, ...entry });
    },
    remove(id) {
      const index = columns.findIndex((c) => c.id === id);

      if (index !== -1) columns.splice(index, 1);
    },
    span(id) {
      const me = columns.find((c) => c.id === id);

      if (!me || !me.visible) return 0;
      if (!me.stretch) return me.width;

      // Only redistribute space a hidden sibling vacated - never fill space a
      // partial layout left empty on purpose.
      const freed = columns.filter((c) => !c.visible).reduce((sum, c) => sum + c.width, 0);

      if (freed <= 0) return me.width;

      const stretchers = columns.filter((c) => c.visible && c.stretch);
      const base = stretchers.reduce((sum, c) => sum + c.width, 0);

      if (base <= 0) return me.width;

      // Largest-remainder apportionment so the integer shares still sum to `freed`.
      const shares = stretchers.map((c) => {
        const exact = (freed * c.width) / base;
        const whole = Math.floor(exact);

        return { id: c.id, whole, frac: exact - whole };
      });

      let remainder = freed - shares.reduce((sum, s) => sum + s.whole, 0);

      shares.sort((a, b) => b.frac - a.frac);
      for (let i = 0; i < shares.length && remainder > 0; i++, remainder--) shares[i].whole += 1;

      const mine = shares.find((s) => s.id === id)?.whole ?? 0;

      return Math.min(12, me.width + mine);
    }
  };

  setContext("column_grid", grid);
  return grid;
}

/** @returns {ColumnGrid | undefined} */
export function getColumnGrid() {
  return get("column_grid");
}
