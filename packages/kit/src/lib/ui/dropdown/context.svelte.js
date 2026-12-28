import { getContext as get, setContext } from "svelte";

const MENU_CONTEXT = Symbol("dropdown-menu");
const POPOVER_CONTEXT = Symbol("dropdown-popover");

/**
 * Why a popover closed itself.
 *
 * @typedef {"escape" | "outside" | "picked" | "tab-out" | "anchor-gone"} PopoverCloseReason
 */

/**
 * @typedef PopoverContext
 * @property {() => boolean} isActive
 * @property {() => "pointer" | "keyboard" | "hover"} getOpenSource
 * @property {(reason: PopoverCloseReason) => void} close
 * @property {() => import("./anchor.js").PopoverBoundary | null | undefined} getBoundary What it
 *   stays within, which a sublist of a menu in it stays within too.
 */

/**
 * @typedef DropdownContext
 * @property {boolean} showing
 * @property {string} id
 * @property {"pointer" | "keyboard" | "hover"} open_source
 */

/** @param {DropdownContext} opts */
export function initContext({ showing, id, open_source }) {
  const ctx = $state({ showing, id, open_source });

  setContext("ctx", ctx);
  return ctx;
}

/** @returns {DropdownContext} */
export function getContext() {
  return get("ctx");
}

/** @param {PopoverContext} context */
export function initPopoverContext(context) {
  setContext(POPOVER_CONTEXT, context);
}

/** @returns {PopoverContext | undefined} */
export function getPopoverContext() {
  return get(POPOVER_CONTEXT);
}

/**
 * @typedef MenuSubmenuHandle
 * @property {() => void} close Closes the sublist.
 * @property {() => void} closeToRow Closes the sublist and focuses its row.
 * @property {() => void} enter Moves focus into the sublist, as → on its row does.
 * @property {() => boolean} isHoverOpened Whether it opened under the pointer, without focus.
 * @property {(node: Node) => boolean} contains Whether the node is in the sublist.
 */

/**
 * @typedef MenuContext
 * @property {(submenu: MenuSubmenuHandle) => () => void} claimSubmenu Records the sublist that
 *   opened, closing any other, since a menu shows one at a time; returns its release.
 * @property {() => boolean} hasOpenSubmenu Whether a sublist of the menu is open, which one that
 *   opens now replaces at once rather than fading in.
 * @property {(is_open_in_place: boolean) => void} setSubmenuInPlace Shows only a submenu's list in
 *   the menu, while it is open in the menu's place on a phone.
 * @property {(aim: {
 *   from: import("./menu-aim.js").AimPoint;
 *   to: import("./menu-aim.js").AimPoint;
 *   panel: HTMLElement;
 * }) => void} startAim
 *   The pointer left an open sublist's row, last on it at `from`, now at `to`: if that move heads for
 *   the sublist, it is on its way there until a move leaves the way.
 * @property {(point: import("./menu-aim.js").AimPoint, panel: HTMLElement) => boolean} isInGap
 *   Whether `point` is in the gap between the menu and its open sublist, which counts as the
 *   sublist.
 * @property {() => boolean} isAiming Whether the pointer is on its way to the open sublist.
 * @property {(point: import("./menu-aim.js").AimPoint) => boolean} isAimingAt Whether a move to
 *   `point` would still be on its way.
 */

/** @param {MenuContext} context */
export function initMenuContext(context) {
  setContext(MENU_CONTEXT, context);
}

/** @returns {MenuContext | false} */
export function getMenuContext() {
  return get(MENU_CONTEXT) ?? false;
}
