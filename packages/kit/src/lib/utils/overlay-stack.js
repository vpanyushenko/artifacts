import { isComposingKey } from "./composing.js";

export const OVERLAY_PRIORITY = {
  background: 0,
  default: 1
};

/**
 * @typedef {{
 *   owner: symbol;
 *   priority: number;
 *   order: number;
 *   getElement?: () => Element | undefined;
 * }} ActiveOverlay
 */

/**
 * @typedef {{
 *   element: Element;
 *   zIndex: number;
 * }} PaintLayer
 */

/** @type {ActiveOverlay[]} */
const ACTIVE_OVERLAYS = [];
/** @type {WeakSet<object>} */
const CLAIMED_ESCAPE_EVENTS = new WeakSet();
/** @type {WeakSet<object>} */
const CLAIMED_POINTER_DISMISS_EVENTS = new WeakSet();
/**
 * The owner on top as the press each event belongs to began, undefined with nothing open.
 *
 * @type {WeakMap<object, { owner: symbol | undefined }>}
 */
const PRESS_STARTS = new WeakMap();
/** @type {{ owner: symbol | undefined } | undefined} */
let press_start;
let registration_order = 0;

/** @param {PointerEvent} event */
function readPressStart(event) {
  // No mouseup ends any finger's press but the first one's.
  if (!event.isPrimary) return;

  press_start = { owner: getTopOverlay()?.owner };
  PRESS_STARTS.set(event, press_start);
}

/** @param {MouseEvent} event */
function endPress(event) {
  if (press_start) PRESS_STARTS.set(event, press_start);

  press_start = undefined;
}

// Ahead of every handler on the page, since one of them may open a layer as the press goes down or
// lifts, and that layer is on top by the time any other listener asks.
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", readPressStart, true);
  window.addEventListener("mouseup", endPress, true);
}

/**
 * @param {CSSStyleDeclaration} style
 * @param {CSSStyleDeclaration | undefined} parent_style
 */
function createsStackingContext(style, parent_style) {
  const position = style.position || "static";
  const z_index = style.zIndex || "auto";
  const positioned = ["absolute", "relative", "fixed", "sticky"].includes(position);
  const parent_display = parent_style?.display || "";
  const flex_or_grid_item = ["flex", "inline-flex", "grid", "inline-grid"].includes(parent_display);
  const opacity = style.opacity || "1";
  const transform = style.transform || "none";
  const scale = style.scale || "none";
  const rotate = style.rotate || "none";
  const translate = style.translate || "none";
  const perspective = style.perspective || "none";
  const filter = style.filter || "none";
  const backdrop_filter = style.backdropFilter || "none";
  const clip_path = style.clipPath || "none";
  const mask = style.mask || "none";
  const mask_image = style.maskImage || "none";
  const mask_border_source = style.getPropertyValue("mask-border-source") || "none";
  const webkit_mask_image = style.webkitMaskImage || "none";
  const isolation = style.isolation || "auto";
  const mix_blend_mode = style.mixBlendMode || "normal";
  const contain = style.contain || "";
  const will_change = (style.willChange || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return (
    position === "fixed" ||
    position === "sticky" ||
    ((positioned || flex_or_grid_item) && z_index !== "auto") ||
    Number.parseFloat(opacity) < 1 ||
    transform !== "none" ||
    scale !== "none" ||
    rotate !== "none" ||
    translate !== "none" ||
    perspective !== "none" ||
    filter !== "none" ||
    backdrop_filter !== "none" ||
    clip_path !== "none" ||
    mask !== "none" ||
    mask_image !== "none" ||
    mask_border_source !== "none" ||
    webkit_mask_image !== "none" ||
    isolation === "isolate" ||
    mix_blend_mode !== "normal" ||
    will_change.some((value) =>
      [
        "transform",
        "scale",
        "rotate",
        "translate",
        "opacity",
        "filter",
        "backdrop-filter",
        "perspective",
        "clip-path",
        "mask",
        "isolation",
        "mix-blend-mode",
        "contain"
      ].includes(value)
    ) ||
    /(^|\s)(layout|paint|strict|content)(\s|$)/.test(contain)
  );
}

/** @param {ActiveOverlay} overlay */
function getPaintPath(overlay) {
  if (!overlay.getElement) return [];

  const leaf = overlay.getElement?.();
  const view = leaf?.ownerDocument?.defaultView;

  if (!leaf || !leaf.isConnected || !view) return undefined;

  /** @type {PaintLayer[]} */
  const path = [];
  /** @type {Element | null} */
  let element = leaf;
  const document_element = leaf.ownerDocument.documentElement;

  while (element && element !== document_element) {
    const style = view.getComputedStyle(element);
    const parent_style =
      element.parentElement && element.parentElement !== document_element
        ? view.getComputedStyle(element.parentElement)
        : undefined;

    if (createsStackingContext(style, parent_style)) {
      const parsed_z_index = Number.parseInt(style.zIndex, 10);

      path.unshift({
        element,
        zIndex: Number.isFinite(parsed_z_index) ? parsed_z_index : 0
      });
    }

    element = element.parentElement;
  }

  if (path[path.length - 1]?.element !== leaf) {
    path.push({ element: leaf, zIndex: 0 });
  }

  return path;
}

/** @param {Element} a @param {Element} b */
function compareDocumentOrder(a, b) {
  const position = a.compareDocumentPosition(b);

  if (position & 1) return 0;
  if (position & 4) return -1;
  if (position & 2) return 1;

  return 0;
}

/**
 * @param {ActiveOverlay} a
 * @param {ActiveOverlay} b
 * @param {PaintLayer[]} a_path
 * @param {PaintLayer[]} b_path
 */
function comparePaintOrder(a, b, a_path, b_path) {
  if (a.priority !== b.priority) return a.priority - b.priority;

  const shared_length = Math.min(a_path.length, b_path.length);

  for (let index = 0; index < shared_length; index++) {
    const a_layer = a_path[index];
    const b_layer = b_path[index];

    if (a_layer.element === b_layer.element) continue;
    if (a_layer.zIndex !== b_layer.zIndex) return a_layer.zIndex - b_layer.zIndex;

    const document_order = compareDocumentOrder(a_layer.element, b_layer.element);

    if (document_order !== 0) return document_order;
  }

  if (a_path.length !== b_path.length) return a_path.length - b_path.length;

  return a.order - b.order;
}

function getTopOverlay() {
  /** @type {ActiveOverlay | undefined} */
  let top;
  /** @type {PaintLayer[]} */
  let top_path = [];

  for (const overlay of ACTIVE_OVERLAYS) {
    const path = getPaintPath(overlay);

    if (!path) continue;

    if (!top || comparePaintOrder(overlay, top, path, top_path) > 0) {
      top = overlay;
      top_path = path;
    }
  }

  return top;
}

/**
 * The topmost layer open above the page (a dialog, sheet, menu or the command palette), or null
 * while none is. A background owner, such as the chat's inline prompts, is not a layer.
 *
 * @returns {{ element: Element | undefined } | null}
 */
export function findTopLayer() {
  const top = getTopOverlay();

  if (!top || top.priority < OVERLAY_PRIORITY.default) return null;

  return { element: top.getElement?.() };
}

/**
 * Registers an active overlay or Escape-owning interaction.
 *
 * `getElement` lets the stack derive the browser's actual paint path from every active and passive
 * CSS stacking context. Paths compare z-index at their first divergence, then DOM paint order. A
 * descendant therefore sits above its ancestor while remaining constrained by passive ancestors
 * such as fixed navigation and desktop sidebars. Registration order is only the final tie-breaker.
 *
 * Priority is reserved for non-visual background interactions. A background owner stays beneath
 * every element-backed overlay regardless of mount order.
 *
 * @param {symbol} owner
 * @param {{
 *   placement?: "top" | "background";
 *   priority?: number;
 *   getElement?: () => Element | undefined;
 * }} [options]
 * @returns {() => void}
 */
export function registerOverlay(owner, { placement = "top", priority, getElement } = {}) {
  const resolved_priority =
    priority ??
    (placement === "background" ? OVERLAY_PRIORITY.background : OVERLAY_PRIORITY.default);

  const active_overlay = {
    owner,
    priority: resolved_priority,
    order: ++registration_order,
    getElement
  };

  ACTIVE_OVERLAYS.push(active_overlay);

  let is_released = false;

  return function releaseOverlay() {
    if (is_released) return;

    is_released = true;

    const index = ACTIVE_OVERLAYS.indexOf(active_overlay);

    if (index >= 0) ACTIVE_OVERLAYS.splice(index, 1);
  };
}

/**
 * Claims one Escape event for the topmost active owner.
 *
 * The WeakSet matters when several components listen on `window`: closing the top overlay can make
 * the next owner topmost before the same event reaches its listener. A claimed event must never
 * close a second layer, and one that drops letters being composed closes none.
 *
 * @param {KeyboardEvent
 *   | {
 *       key: string;
 *       isComposing?: boolean;
 *       keyCode?: number;
 *       preventDefault: () => void;
 *       stopImmediatePropagation?: () => void;
 *       stopPropagation?: () => void;
 *     }} event
 * @param {symbol} owner
 * @returns {boolean}
 */
export function claimOverlayEscape(event, owner) {
  if (event.key !== "Escape" || CLAIMED_ESCAPE_EVENTS.has(event)) return false;
  if (isComposingKey(event)) return false;
  if (getTopOverlay()?.owner !== owner) return false;

  CLAIMED_ESCAPE_EVENTS.add(event);
  event.preventDefault();

  if (event.stopImmediatePropagation) {
    event.stopImmediatePropagation();
  } else {
    event.stopPropagation?.();
  }

  return true;
}

/**
 * Claims one press for the layer that was on top as it began. It closes that one alone: not one the
 * page opened during it, nor the next one down where the page has closed that one itself. An event
 * no press leads to, such as the blur of one in an iframe, asks what is on top now.
 *
 * @param {object} event
 * @param {symbol} owner
 */
export function claimOverlayPointerDismiss(event, owner) {
  if (CLAIMED_POINTER_DISMISS_EVENTS.has(event)) return false;

  const top = PRESS_STARTS.get(event) ?? getTopOverlay();

  if (top?.owner !== owner) return false;

  CLAIMED_POINTER_DISMISS_EVENTS.add(event);
  return true;
}
