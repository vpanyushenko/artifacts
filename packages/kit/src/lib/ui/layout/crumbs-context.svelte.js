import { getContext as get, setContext } from "svelte";

const KEY = "crumbs_context";

/**
 * A single crumb's render config, registered by `<LayoutCrumb>` into the parent `<LayoutCrumbs>`.
 * The parent owns rendering + folding, so it needs every crumb's data (not opaque children) to
 * enforce the single-leaf rule and measure widths centrally.
 *
 * @typedef CrumbConfig
 * @type {{
 *   id: string;
 *   order: number;
 *   href?: string;
 *   label: string;
 *   iconUrl?: string;
 *   icon?: import("svelte").Snippet;
 *   badge?: import("svelte").Snippet;
 *   dropdown?: import("svelte").Snippet;
 *   dropdownId?: string;
 *   switchLabel?: string;
 *   switchShortcut?: string;
 *   collapse: "mobile" | "never";
 *   current: boolean;
 *   isLoading: boolean;
 * }}
 */

/**
 * @typedef CrumbsContext
 * @type {{
 *   register: (config: CrumbConfig) => void;
 *   update: (id: string, config: Partial<CrumbConfig>) => void;
 *   unregister: (id: string) => void;
 * }}
 */

/**
 * @param {CrumbsContext} ctx
 * @returns {CrumbsContext}
 */
export function initCrumbsContext(ctx) {
  setContext(KEY, ctx);
  return ctx;
}

/**
 * Undefined when a `<LayoutCrumb>` is used standalone (outside `<LayoutCrumbs>`), in which case the
 * crumb falls back to rendering itself (backwards-compatible with existing hand-rolled navs).
 *
 * @returns {CrumbsContext | undefined}
 */
export function getCrumbsContext() {
  return get(KEY);
}
