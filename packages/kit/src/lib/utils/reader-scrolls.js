/**
 * When the reader last moved each scroller (a wheel, a touch, a scroll key, its scrollbar), so a
 * part that would scroll for them, such as an Accordion revealing a section it opened, can leave
 * them where they took over. A gesture belongs to the scroller that takes it: a wheel over a log
 * that can still scroll that way moves the log, not the thread around it.
 */

/** @type {WeakMap<Element, number>} */
const reader_scrolls = new WeakMap();

// Where each scroller stood when its last scroll event was heard. A passive wheel is heard after
// the scroll it caused, so one turn that carries a log all the way finds it at its end already;
// its last scroll event says where it stood before. A scroller never heard is at 0.
/** @type {WeakMap<Element, { top: number; left: number }>} */
const heard_positions = new WeakMap();

const SCROLL_KEYS = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "];

let is_listening = false;

/** @param {Element} element */
function canScroll(element) {
  const style = getComputedStyle(element);

  return (
    element === document.scrollingElement ||
    /(auto|scroll)/.test(`${style.overflowY} ${style.overflowX}`)
  );
}

/**
 * Whether `node`, standing at `top` and `left`, can go the way a gesture asks on an axis it lets
 * the reader scroll.
 *
 * @param {Element} node
 * @param {{ top: number; left: number }} position
 * @param {{ deltaX: number; deltaY: number }} delta
 * @param {{ scrolls_x: boolean; scrolls_y: boolean }} axes
 */
function canGoFrom(node, { top, left }, { deltaX, deltaY }, { scrolls_x, scrolls_y }) {
  if (scrolls_y && deltaY < 0 && top > 0) return true;
  if (scrolls_y && deltaY > 0 && top + node.clientHeight < node.scrollHeight - 1) return true;
  if (scrolls_x && deltaX < 0 && left > 0) return true;

  return scrolls_x && deltaX > 0 && left + node.clientWidth < node.scrollWidth - 1;
}

/**
 * Where `node` stood before the gesture `delta` moved it: where its last scroll event was heard,
 * when the gesture's own delta reaches from there to where it stands now. A scroller hidden and
 * shown again is back at 0 with no scroll event, farther than a trackpad's first wheel or a notch
 * reaches, so its old place no longer counts and the thread around it can take the gesture.
 *
 * @param {Element} node
 * @param {{ deltaX: number; deltaY: number }} delta
 * @returns {{ top: number; left: number } | null}
 */
function readPositionBefore(node, { deltaX, deltaY }) {
  const heard = heard_positions.get(node) ?? { top: 0, left: 0 };
  const is_in_reach =
    Math.abs(node.scrollTop - heard.top) <= Math.abs(deltaY) + 1 &&
    Math.abs(node.scrollLeft - heard.left) <= Math.abs(deltaX) + 1;

  return is_in_reach ? heard : null;
}

/**
 * Whether `node` can go the way a gesture asks, on an axis it lets the reader scroll, from where it
 * stands now or from where it stood before the gesture moved it: a strip that scrolls sideways
 * never takes a wheel up, wherever its own top sits.
 *
 * @param {Element} node
 * @param {{ deltaX: number; deltaY: number }} delta
 */
function canTakeGesture(node, delta) {
  const is_page = node === document.scrollingElement;
  const style = getComputedStyle(node);
  const axes = {
    scrolls_x: is_page || /(auto|scroll)/.test(style.overflowX),
    scrolls_y: is_page || /(auto|scroll)/.test(style.overflowY)
  };

  if (canGoFrom(node, { top: node.scrollTop, left: node.scrollLeft }, delta, axes)) return true;

  const before = readPositionBefore(node, delta);

  return before !== null && canGoFrom(node, before, delta, axes);
}

/**
 * The scroller a gesture moves: the nearest one around `target` that can still go that way.
 *
 * @param {EventTarget | null} target
 * @param {{ deltaX: number; deltaY: number }} delta
 * @returns {Element | null}
 */
function findScrollTaker(target, delta) {
  for (let node = target instanceof Element ? target : null; node; node = node.parentElement) {
    if (canTakeGesture(node, delta)) return node;
  }

  return document.scrollingElement;
}

/**
 * The scroller inside `container` that takes a gesture, or null when the gesture is the container's
 * own. The container's position is never asked: a passive wheel can arrive after the scroll it
 * caused, by which point a container already at its top no longer reads as able to go up.
 *
 * @param {EventTarget | null} target
 * @param {{ deltaX: number; deltaY: number }} delta
 * @param {Element} container
 * @returns {Element | null}
 */
export function findInnerScrollTaker(target, delta, container) {
  for (
    let node = target instanceof Element ? target : null;
    node && node !== container;
    node = node.parentElement
  ) {
    if (canTakeGesture(node, delta)) return node;
  }

  return null;
}

/** @param {Element | null} element */
function note(element) {
  if (element) reader_scrolls.set(element, performance.now());
}

// A wheel gesture stays with the scroller that took its first event until that scroller's
// scrollend, as Chromium holds it: its momentum keeps going to a pasted log after the log reaches
// its top, and the thread around it never moves. A pause with no wheel ends it too, for a browser
// that fires no scrollend, and so does a wheel the other way, as Chromium ends a wheel's latch when
// it turns: momentum never turns back.
const WHEEL_LATCH_IDLE_MS = 400;

/**
 * @type {{
 *   scroller: Element | null;
 *   last_wheel_at: number;
 *   way_x: number;
 *   way_y: number;
 * } | null}
 */
let wheel_latch = null;

/**
 * Whether `way` goes against `latched`, the way the gesture went on that axis (0 for neither yet).
 *
 * @param {number} way
 * @param {number} latched
 */
function isTurning(way, latched) {
  return way !== 0 && latched !== 0 && way !== latched;
}

/**
 * The scroller the wheel gesture `event` belongs to: the one that took the gesture's first wheel.
 *
 * @param {WheelEvent} event
 */
function readWheelTaker(event) {
  const now = performance.now();
  const way_x = Math.sign(event.deltaX);
  const way_y = Math.sign(event.deltaY);
  const is_latched =
    wheel_latch !== null &&
    now - wheel_latch.last_wheel_at < WHEEL_LATCH_IDLE_MS &&
    !isTurning(way_x, wheel_latch.way_x) &&
    !isTurning(way_y, wheel_latch.way_y) &&
    (wheel_latch.scroller === null || wheel_latch.scroller.isConnected);

  if (!is_latched || !wheel_latch) {
    wheel_latch = {
      scroller: findScrollTaker(event.target, event),
      last_wheel_at: now,
      way_x,
      way_y
    };
  }

  wheel_latch.last_wheel_at = now;
  wheel_latch.way_x ||= way_x;
  wheel_latch.way_y ||= way_y;

  return wheel_latch.scroller;
}

/** @param {Event} event */
function onscrollend(event) {
  const scroller = event.target === document ? document.scrollingElement : event.target;

  if (wheel_latch && wheel_latch.scroller === scroller) wheel_latch = null;
}

/** @param {Event} event */
function onscroll(event) {
  const scroller = event.target === document ? document.scrollingElement : event.target;

  if (scroller instanceof Element) {
    heard_positions.set(scroller, { top: scroller.scrollTop, left: scroller.scrollLeft });
  }
}

/** @param {WheelEvent} event */
function onwheel(event) {
  note(readWheelTaker(event));
}

/**
 * The scroller inside `container` that the wheel gesture `event` belongs to, or null when the
 * gesture is the container's own (or began outside it). A gesture belongs to the scroller that took
 * its first wheel until that scroller's scrollend, so momentum that carries on after a pasted log
 * reaches its top is still the log's.
 *
 * @param {WheelEvent} event
 * @param {Element} container
 * @returns {Element | null}
 */
export function findInnerWheelTaker(event, container) {
  const taker = wheel_latch ? wheel_latch.scroller : findScrollTaker(event.target, event);

  return taker && taker !== container && container.contains(taker) ? taker : null;
}

let touch_y = 0;
let touch_x = 0;

/** @param {TouchEvent} event */
function ontouchstart(event) {
  touch_y = event.touches[0]?.clientY ?? 0;
  touch_x = event.touches[0]?.clientX ?? 0;
}

/** @param {TouchEvent} event */
function ontouchmove(event) {
  const y = event.touches[0]?.clientY ?? touch_y;
  const x = event.touches[0]?.clientX ?? touch_x;

  // A finger moving down scrolls up.
  note(findScrollTaker(event.target, { deltaX: touch_x - x, deltaY: touch_y - y }));
  touch_y = y;
  touch_x = x;
}

/** @param {KeyboardEvent} event */
function onkeydown(event) {
  if (!SCROLL_KEYS.includes(event.key) || event.defaultPrevented) return;

  const target = event.target;

  if (target instanceof Element && target.closest("input, textarea, select, [contenteditable]")) {
    return;
  }

  const delta_y = ["ArrowUp", "PageUp", "Home"].includes(event.key) || event.shiftKey ? -1 : 1;

  note(findScrollTaker(target, { deltaX: 0, deltaY: delta_y }));
}

// A press on a scroller itself, rather than on its content, is on its scrollbar.
/** @param {PointerEvent} event */
function onpointerdown(event) {
  if (event.target instanceof Element && canScroll(event.target)) note(event.target);
}

/** Starts listening for the reader's gestures, once for the page. */
export function watchReaderScrolls() {
  if (is_listening || typeof window === "undefined") return;

  is_listening = true;
  window.addEventListener("wheel", onwheel, { capture: true, passive: true });
  window.addEventListener("scrollend", onscrollend, { capture: true, passive: true });
  window.addEventListener("scroll", onscroll, { capture: true, passive: true });
  window.addEventListener("touchstart", ontouchstart, { capture: true, passive: true });
  window.addEventListener("touchmove", ontouchmove, { capture: true, passive: true });
  window.addEventListener("keydown", onkeydown, { capture: true });
  window.addEventListener("pointerdown", onpointerdown, { capture: true });
}

/**
 * Whether the reader moved any scroller around `node`, or the page, since `since`
 * (performance.now()).
 *
 * @param {Element} node
 * @param {number} since
 */
export function isReaderScrollingSince(node, since) {
  for (let element = node.parentElement; element; element = element.parentElement) {
    if ((reader_scrolls.get(element) ?? -Infinity) >= since) return true;
  }

  const page = document.scrollingElement;

  return Boolean(page && (reader_scrolls.get(page) ?? -Infinity) >= since);
}
