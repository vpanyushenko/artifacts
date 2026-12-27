import { createContext } from "svelte";

/**
 * @typedef {{
 *   active_tab_id: string;
 *   theme: "segments" | "tabs";
 *   loading: boolean;
 *   size: "small" | "medium" | "large";
 *   is_disabled: boolean;
 *   has_indicator: boolean;
 *   indicator_class: string;
 *   is_gliding: boolean;
 *   explained_tab_id: string;
 *   find_tab: (id: string) => HTMLElement | null;
 * }} Context
 */

/** @type {[() => Context, (context: Context) => Context, () => boolean]} */
const [getTabsContext, setTabsContext, hasTabsContext] = createContext();

/** @param {Pick<Context, "active_tab_id" | "theme" | "size" | "loading" | "is_disabled">} options */
export function initContext({
  active_tab_id = "",
  theme = "segments",
  size = "large",
  loading = false,
  is_disabled = false
}) {
  // has_indicator and indicator_class come from a TabsActive inside; is_gliding is set while its
  // slider glides from one tab to the next. find_tab, set by the wrapper, finds a tab by its id in
  // this tablist alone: two bars on a page may share a tab's name. explained_tab_id is the option
  // whose reason the keys or a finger show: one that is off, passed by an arrow, tapped, or picked and
  // holding focus.
  const ctx = $state({
    active_tab_id,
    theme,
    size,
    loading,
    is_disabled,
    has_indicator: false,
    indicator_class: "",
    is_gliding: false,
    explained_tab_id: "",
    /** @type {(id: string) => HTMLElement | null} */
    find_tab: () => null
  });

  setTabsContext(ctx);
  return ctx;
}

/** @returns {Context | undefined} */
export function getContext() {
  return hasTabsContext() ? getTabsContext() : undefined;
}
