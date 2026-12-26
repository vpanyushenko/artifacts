import { getContext as get, setContext } from "svelte";

/**
 * @param {Object} options
 * @param {boolean} options.isOpen
 */
export function initContext(options = { isOpen: false }) {
  const ctx = $state(options);

  setContext("sidebar_context", ctx);
  return ctx;
}

/** @returns {{ isOpen: boolean; items: Record<string, string> }} */
export function getContext() {
  return get("sidebar_context");
}

/**
 * Active-item registry shared by all SidebarItems under a SidebarWrapper. Items call
 * `register(href)` at script init and `unregister(href)` on destroy. Reads of `hrefs` go through a
 * getter so consumers (e.g. each Item's `is_active` derived) subscribe to the underlying $state
 * proxy and re-compute when items mount/unmount.
 *
 * Methods + getter instead of raw state lets Items perform their side effect via plain lifecycle
 * hooks — no `$effect` reading/writing the same state, no infinite-loop risk.
 *
 * The active item also hands the wrapper its element, which the wrapper's one highlight moves to.
 *
 * @typedef {{
 *   readonly hrefs: string[];
 *   register: (href: string) => void;
 *   unregister: (href: string) => void;
 *   readonly active_item: HTMLElement | null;
 *   showActiveItem: (element: HTMLElement) => void;
 *   hideActiveItem: (element: HTMLElement) => void;
 * }} SidebarActiveContext
 */

const SIDEBAR_ACTIVE_KEY = "sidebar_active_context";

/**
 * The items that say they are active, latest last; the highlight goes to the latest. It is plain
 * data, never read back from state: on a navigation the newly active item's effect and the old
 * one's cleanup run in either order, and a cleanup can read the state as it was before the new
 * item's write.
 */
export function createShownItems() {
  /** @type {HTMLElement[]} */
  const items = [];

  /** @param {HTMLElement} element */
  function remove(element) {
    const index = items.indexOf(element);

    if (index >= 0) items.splice(index, 1);
  }

  return {
    /** @param {HTMLElement} element @returns {HTMLElement} */
    show(element) {
      remove(element);
      items.push(element);
      return element;
    },
    /** @param {HTMLElement} element @returns {HTMLElement | null} */
    hide(element) {
      remove(element);
      return items[items.length - 1] ?? null;
    }
  };
}

/** @returns {SidebarActiveContext} */
export function initActiveContext() {
  /** @type {string[]} */
  const hrefs = $state([]);
  const shown_items = createShownItems();
  /** @type {HTMLElement | null} */
  let active_item = $state(null);
  /** @type {SidebarActiveContext} */
  const ctx = {
    get hrefs() {
      return hrefs;
    },
    register(href) {
      hrefs.push(href);
    },
    unregister(href) {
      const i = hrefs.indexOf(href);

      if (i >= 0) hrefs.splice(i, 1);
    },
    get active_item() {
      return active_item;
    },
    showActiveItem(element) {
      active_item = shown_items.show(element);
    },
    hideActiveItem(element) {
      active_item = shown_items.hide(element);
    }
  };

  setContext(SIDEBAR_ACTIVE_KEY, ctx);
  return ctx;
}

/** @returns {SidebarActiveContext | undefined} */
export function getActiveContext() {
  return get(SIDEBAR_ACTIVE_KEY);
}

/**
 * Pick the registered href that is the deepest segment-boundary prefix of `path`. Returns null when
 * no item qualifies. Ties broken by source order (first match in `hrefs` wins).
 *
 * Segments come from `/`-split with empty parts removed, so `/users` and `/user` never collide.
 * `/charts/area` beats `/charts` at path `/charts/area` because 2 matching segments > 1.
 *
 * @param {string} path
 * @param {string[]} hrefs
 * @returns {string | null}
 */
export function computeActiveHref(path, hrefs) {
  const path_segments = path.split("/").filter(Boolean);
  /** @type {string | null} */
  let winner = null;
  let winner_depth = -1;

  for (const raw of hrefs) {
    if (!raw) continue;

    const clean = raw.split("?")[0].split("#")[0];
    // The "/" home item has 0 segments — it qualifies iff path also has 0 segments
    // (i.e. we're literally at "/"). Any deeper item wins by virtue of more segments.
    const item_segments = clean.split("/").filter(Boolean);

    if (item_segments.length > path_segments.length) continue;

    let ok = true;

    for (let i = 0; i < item_segments.length; i++) {
      if (item_segments[i] !== path_segments[i]) {
        ok = false;
        break;
      }
    }

    if (ok && item_segments.length > winner_depth) {
      winner_depth = item_segments.length;
      winner = raw;
    }
  }

  return winner;
}
