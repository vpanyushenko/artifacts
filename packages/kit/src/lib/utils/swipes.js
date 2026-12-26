// A trackpad's swipe comes as wheel events: its fingers' deltas, then a glide after they lift that
// only fades. What's swiped follows the fingers; once the deltas fade (the fingers lifted) or stop,
// it's let go, and the rest of the glide is that swipe's. Deltas that rise again, turn back or
// change axis are fingers back on the trackpad: a new swipe, glide or not. A finger on a screen
// reads the same way, by its pointer.

// Fingers that rest this long have let go, as far as wheel events can tell.
const HELD_QUIET_MS = 80;
// A swipe is over once nothing has come for this long: a glide's last events come further apart.
const GLIDE_QUIET_MS = 120;
// Deltas compared at a time: the newest half against the half before it.
const TREND_WINDOW = 6;
// After letting go, how long before rising deltas count as a new swipe rather than glide noise.
const NEW_SWIPE_AFTER_MS = 150;
// How far a swipe goes before its axis is read, on a trackpad and on a screen.
const WHEEL_LOCK_PX = 4;
const TOUCH_LOCK_PX = 8;
const SPEED_WINDOW_MS = 60;
const TOUCH_STEPS = 8;
// What a wheel that counts in lines moves by.
const LINE_PX = 16;

/** @typedef {"x" | "y"} SwipeAxis */
/** @typedef {{ delta: number; at: number }} SwipeStep */

/**
 * @typedef {{
 *   moved: number;
 *   speed: number;
 *   isTouch: boolean;
 * }} SwipeEnd How far the swipe went and how fast it was going, in px and px a ms, positive toward
 *   what comes next.
 */

/**
 * @typedef {{
 *   canTake: (axis: SwipeAxis, direction: number, target: EventTarget | null) => boolean;
 *   getThreshold: () => number;
 *   onstart?: (axis: SwipeAxis) => void;
 *   onmove: (moved: number) => void;
 *   onend: (end: SwipeEnd) => boolean;
 * }} SwipeHandlers `canTake` leaves a swipe to the page or a scroller; `getThreshold` is how far one
 *   goes before its fading deltas let go; `onend` says whether it moved on.
 */

/**
 * @typedef {{
 *   state: "undecided" | "held" | "released" | "elsewhere";
 *   axis: SwipeAxis | null;
 *   x: number;
 *   y: number;
 *   moved: number;
 *   steps: SwipeStep[];
 *   sizes: number[];
 *   last_at: number;
 *   released_at: number;
 *   timer: ReturnType<typeof setTimeout> | undefined;
 * }} WheelSwipe
 */

/**
 * @typedef {{
 *   id: number;
 *   x: number;
 *   y: number;
 *   axis: SwipeAxis | null;
 *   moved: number;
 *   steps: SwipeStep[];
 * }} TouchSwipe
 */

/** @param {number[]} values */
function readAverage(values) {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);
}

/** @param {number[]} sizes */
function readTrend(sizes) {
  if (sizes.length < TREND_WINDOW) return "steady";

  const half = TREND_WINDOW / 2;
  const older = readAverage(sizes.slice(-TREND_WINDOW, -half));
  const newer = readAverage(sizes.slice(-half));

  if (newer < older * 0.85) return "fading";
  if (newer > older * 1.3 && newer > 3) return "rising";

  return "steady";
}

/** @param {SwipeStep[]} steps */
function readSpeed(steps) {
  const last_at = steps[steps.length - 1]?.at ?? 0;
  const recent = steps.filter((step) => step.at >= last_at - SPEED_WINDOW_MS);
  const elapsed = last_at - (recent[0]?.at ?? 0);

  if (elapsed <= 0) return 0;

  return recent.slice(1).reduce((sum, step) => sum + step.delta, 0) / elapsed;
}

/**
 * @param {number} x
 * @param {number} y
 * @returns {SwipeAxis}
 */
function readAxis(x, y) {
  return Math.abs(x) >= Math.abs(y) ? "x" : "y";
}

/**
 * @param {WheelSwipe} swipe
 * @param {{ dx: number; dy: number; at: number }} event
 */
function isNewSwipe(swipe, { dx, dy, at }) {
  if (swipe.state === "undecided" || swipe.state === "held") return false;

  const along = swipe.axis === "x" ? dx : dy;
  const across = swipe.axis === "x" ? dy : dx;

  if (Math.abs(across) > 3 && Math.abs(across) > Math.abs(along) * 2) return true;
  if (swipe.state === "elsewhere") return false;
  if (Math.abs(along) > 2 && Math.sign(along) !== Math.sign(swipe.moved)) return true;

  return at - swipe.released_at > NEW_SWIPE_AFTER_MS && readTrend(swipe.sizes) === "rising";
}

/**
 * Whether something between what's under the pointer and `scope`, itself included, still scrolls
 * that way: it takes the swipe first.
 *
 * @param {EventTarget | null} target
 * @param {{ scope: Element; axis: SwipeAxis; direction: number }} options
 */
export function isScrolledInside(target, { scope, axis, direction }) {
  let node = target instanceof Element ? target : null;

  while (node) {
    const style = getComputedStyle(node);
    const overflow = axis === "x" ? style.overflowX : style.overflowY;

    if (overflow === "auto" || overflow === "scroll") {
      const at = axis === "x" ? node.scrollLeft : node.scrollTop;
      const room =
        axis === "x" ? node.scrollWidth - node.clientWidth : node.scrollHeight - node.clientHeight;

      if (direction > 0 ? at < room - 1 : at > 0) return true;
    }

    node = node === scope ? null : node.parentElement;
  }

  return false;
}

/**
 * Reads swipes over `node`, a trackpad's and a finger's. `onwheel` is returned for wheel events
 * that reach it another way, such as from a page in a frame.
 *
 * @param {HTMLElement} node
 * @param {SwipeHandlers} handlers
 */
export function takeSwipes(node, handlers) {
  /** @type {WheelSwipe | null} */
  let swipe = null;
  /** @type {TouchSwipe | null} */
  let touch = null;

  /**
   * @param {WheelSwipe} held
   * @param {number} speed
   */
  function release(held, speed) {
    held.state = "released";
    held.released_at = held.last_at;

    return handlers.onend({ moved: held.moved, speed, isTouch: false });
  }

  /** @param {WheelSwipe} held */
  function endSwipe(held) {
    clearTimeout(held.timer);

    if (swipe === held) swipe = null;
  }

  /**
   * Fingers that rest have let go. One that moved on keeps what follows as its glide; one that fell
   * back is over, so fingers that go on start again.
   *
   * @param {WheelSwipe} held
   */
  function releaseAtRest(held) {
    if (!release(held, 0)) endSwipe(held);
  }

  /** @param {WheelSwipe} held */
  function waitForQuiet(held) {
    clearTimeout(held.timer);

    if (held.state !== "held") {
      held.timer = setTimeout(() => endSwipe(held), GLIDE_QUIET_MS);
      return;
    }

    held.timer = setTimeout(() => {
      held.timer = setTimeout(() => endSwipe(held), GLIDE_QUIET_MS - HELD_QUIET_MS);
      releaseAtRest(held);
    }, HELD_QUIET_MS);
  }

  /**
   * Ends the swipe before this event where the event is not its own.
   *
   * @param {{ dx: number; dy: number; at: number }} event
   */
  function closeLastSwipe(event) {
    if (!swipe) return;

    const last = swipe;
    const quiet = event.at - last.last_at;

    last.sizes = [...last.sizes, Math.max(Math.abs(event.dx), Math.abs(event.dy))].slice(
      -TREND_WINDOW
    );

    if (last.state === "held" && quiet > HELD_QUIET_MS) releaseAtRest(last);
    if (quiet > GLIDE_QUIET_MS || isNewSwipe(last, event)) endSwipe(last);
  }

  /** @param {WheelEvent} event */
  function onwheel(event) {
    if (event.ctrlKey) return;

    let unit = 1;

    if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) unit = LINE_PX;
    else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) unit = node.clientHeight;

    const dx = event.deltaX * unit;
    const dy = event.deltaY * unit;
    // A page in a frame stamps its events from its own start, so those take this page's clock.
    const at = event.view === window ? event.timeStamp : performance.now();

    closeLastSwipe({ dx, dy, at });

    swipe ??= {
      state: "undecided",
      axis: null,
      x: 0,
      y: 0,
      moved: 0,
      steps: [],
      sizes: [Math.max(Math.abs(dx), Math.abs(dy))],
      last_at: at,
      released_at: 0,
      timer: undefined
    };

    const held = swipe;
    let delta = held.axis === "x" ? dx : dy;

    held.last_at = at;

    if (held.state === "undecided") {
      held.x += dx;
      held.y += dy;

      const axis = readAxis(held.x, held.y);
      const is_taken = handlers.canTake(axis, Math.sign(held[axis]), event.target);

      delta = held[axis];

      if (Math.abs(delta) >= WHEEL_LOCK_PX && Math.abs(held.x) !== Math.abs(held.y)) {
        held.axis = axis;
        held.state = is_taken ? "held" : "elsewhere";

        if (is_taken) handlers.onstart?.(axis);
      } else if (is_taken) {
        event.preventDefault();
      }
    }

    // Also keeps a sideways swipe from going back a page in the browser, its glide included.
    if (held.state === "held" || held.state === "released") event.preventDefault();

    if (held.state === "held") {
      held.moved += delta;
      held.steps = [...held.steps, { delta, at }].slice(-TREND_WINDOW);
      handlers.onmove(held.moved);
    }

    waitForQuiet(held);

    if (
      held.state === "held" &&
      Math.abs(held.moved) > handlers.getThreshold() &&
      readTrend(held.sizes) === "fading"
    ) {
      release(held, readSpeed(held.steps));
      waitForQuiet(held);
    }
  }

  /** @param {PointerEvent} event */
  function onpointerdown(event) {
    if (event.pointerType === "mouse" || !event.isPrimary) return;

    touch = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      axis: null,
      moved: 0,
      steps: []
    };
  }

  /** @param {PointerEvent} event */
  function onpointermove(event) {
    if (!touch || event.pointerId !== touch.id) return;

    // What's under a finger goes with it, so a finger moving left brings what comes next.
    const x = touch.x - event.clientX;
    const y = touch.y - event.clientY;

    if (!touch.axis) {
      if (Math.max(Math.abs(x), Math.abs(y)) < TOUCH_LOCK_PX) return;

      const axis = readAxis(x, y);

      if (!handlers.canTake(axis, Math.sign(axis === "x" ? x : y), event.target)) {
        touch = null;
        return;
      }

      touch.axis = axis;
      node.setPointerCapture(event.pointerId);
      handlers.onstart?.(axis);
    }

    const moved = touch.axis === "x" ? x : y;
    const step = { delta: moved - touch.moved, at: event.timeStamp };

    touch.steps = [...touch.steps, step].slice(-TOUCH_STEPS);
    touch.moved = moved;
    handlers.onmove(moved);
  }

  /** @param {PointerEvent} event */
  function onpointerend(event) {
    if (!touch || event.pointerId !== touch.id) return;

    const { axis, moved, steps } = touch;

    touch = null;

    if (!axis) return;

    const is_cancelled = event.type === "pointercancel";
    const is_resting = event.timeStamp - (steps[steps.length - 1]?.at ?? 0) > SPEED_WINDOW_MS;

    handlers.onend({
      moved: is_cancelled ? 0 : moved,
      speed: is_resting || is_cancelled ? 0 : readSpeed(steps),
      isTouch: true
    });
  }

  node.addEventListener("wheel", onwheel, { passive: false });
  node.addEventListener("pointerdown", onpointerdown);
  node.addEventListener("pointermove", onpointermove);
  node.addEventListener("pointerup", onpointerend);
  node.addEventListener("pointercancel", onpointerend);

  return {
    onwheel,
    destroy() {
      clearTimeout(swipe?.timer);
      node.removeEventListener("wheel", onwheel);
      node.removeEventListener("pointerdown", onpointerdown);
      node.removeEventListener("pointermove", onpointermove);
      node.removeEventListener("pointerup", onpointerend);
      node.removeEventListener("pointercancel", onpointerend);
    }
  };
}
