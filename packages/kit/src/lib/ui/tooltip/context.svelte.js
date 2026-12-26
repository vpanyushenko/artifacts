import { createContext } from "svelte";

/**
 * @typedef {{
 *   is_showing: boolean;
 *   placement: "top" | "bottom" | "left" | "right";
 *   root_id: string;
 *   has_tooltip: boolean;
 *   popover_count: number;
 * }} TooltipContext
 */

/** @type {[() => TooltipContext, (context: TooltipContext) => TooltipContext, () => boolean]} */
const [getTooltipContext, setTooltipContext, hasTooltipContext] = createContext();

/**
 * `has_tooltip` says whether a tooltip wraps what is inside the context: a table cell opens one for
 * its row link's tooltip whether or not it has one. `popover_count` counts the TooltipPopovers
 * mounted inside it: with none, the tooltip has nothing to show (a Tooltip whose label is empty).
 *
 * @param {Partial<TooltipContext>} [options]
 * @returns {TooltipContext}
 */
export function initContext({
  is_showing = false,
  placement = "top",
  root_id = "",
  has_tooltip = true,
  popover_count = 0
} = {}) {
  const ctx = $state({ is_showing, placement, root_id, has_tooltip, popover_count });

  setTooltipContext(ctx);
  return ctx;
}

/** @returns {TooltipContext | undefined} */
export function getContext() {
  return hasTooltipContext() ? getTooltipContext() : undefined;
}
