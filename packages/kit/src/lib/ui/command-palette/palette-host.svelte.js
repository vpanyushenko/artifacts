/**
 * A Kit dialog the command palette can take the place of. While the palette is open over it, the
 * dialog draws the palette's panel instead of its own content, so the two read as one surface; its
 * own content stays mounted, with what was typed in it, and comes back when the palette closes.
 *
 * `label` names the dialog in the palette's header and `caption` adds a line under it; `show` hands
 * the dialog the palette's panel to draw and `hide` takes it back; `fill` lets the panel take the
 * dialog's whole height, as in a drawer.
 *
 * @typedef {{
 *   getElement: () => Element | null | undefined;
 *   label: () => string;
 *   caption?: () => string;
 *   show: (panel: import("svelte").Snippet) => void;
 *   hide: () => void;
 *   fill?: boolean;
 * }} PaletteHost
 */

/** @type {PaletteHost[]} */
const PALETTE_HOSTS = [];

/** @type {Map<PaletteHost, Set<() => void>>} */
const PALETTE_HOST_RELEASE_WATCHERS = new Map();

/**
 * Offers an open dialog as the palette's place. The dialog's element must be the one it registers
 * as its layer, so the palette finds it from the layer it opened over.
 *
 * @param {PaletteHost} host
 * @returns {() => void}
 */
export function registerPaletteHost(host) {
  PALETTE_HOSTS.push(host);

  return function releasePaletteHost() {
    const index = PALETTE_HOSTS.indexOf(host);

    if (index < 0) return;

    PALETTE_HOSTS.splice(index, 1);

    const watchers = PALETTE_HOST_RELEASE_WATCHERS.get(host);

    PALETTE_HOST_RELEASE_WATCHERS.delete(host);

    for (const onRelease of watchers ?? []) onRelease();
  };
}

/**
 * Calls `onRelease` when `host` stops being offered, as when its dialog closes with the palette
 * still in its place, so the palette closes with it instead of staying open with nowhere to draw.
 *
 * @param {PaletteHost} host
 * @param {() => void} onRelease
 * @returns {() => void} Stops watching.
 */
export function watchPaletteHost(host, onRelease) {
  let watchers = PALETTE_HOST_RELEASE_WATCHERS.get(host);

  if (!watchers) {
    watchers = new Set();
    PALETTE_HOST_RELEASE_WATCHERS.set(host, watchers);
  }

  watchers.add(onRelease);

  return function stopWatchingPaletteHost() {
    PALETTE_HOST_RELEASE_WATCHERS.get(host)?.delete(onRelease);
  };
}

/**
 * The dialog that hosts the palette for the layer whose element is `element`, if any.
 *
 * @param {Element | null | undefined} element
 */
export function findPaletteHost(element) {
  if (!element) return undefined;

  return PALETTE_HOSTS.find((host) => host.getElement() === element);
}
