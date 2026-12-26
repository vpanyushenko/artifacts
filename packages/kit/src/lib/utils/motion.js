import { flip } from "svelte/animate";
import { prefersReducedMotion } from "svelte/motion";
import { fade, fly, slide } from "svelte/transition";

/**
 * Kit's transitions on the `--motion-*` variables in app.css, read off the element as it starts, so
 * an app or theme that sets them restyles every transition. Under reduced motion nothing moves:
 * travel drops to nothing and springs land at once, while fades keep their duration.
 */

/** @typedef {"instant" | "quick" | "base" | "gentle"} MotionDuration */
/** @typedef {"snappy" | "smooth" | "lively"} MotionSpring */
/** @typedef {(t: number) => number} MotionEasing */

const KEYWORD_EASINGS = {
  ease: "cubic-bezier(0.25, 0.1, 0.25, 1)",
  "ease-in": "cubic-bezier(0.42, 0, 1, 1)",
  "ease-out": "cubic-bezier(0, 0, 0.58, 1)",
  "ease-in-out": "cubic-bezier(0.42, 0, 0.58, 1)",
  linear: "linear(0, 1)"
};

/** @type {Map<string, MotionEasing>} */
const EASING_CACHE = new Map();

// Names a morph's fade on each child, so the next morph replaces it rather than reading its opacity.
const MORPH_FADE_ID = "motion-morph-fade";

/**
 * A CSS time as milliseconds: "120ms", "0.3s". Anything else is no time at all.
 *
 * @param {string} value
 */
export function parseMotionDuration(value) {
  const match = value.trim().match(/^(-?[\d.]+)(ms|s)$/);

  if (!match) return 0;

  return Number(match[1]) * (match[2] === "s" ? 1000 : 1);
}

/** @param {number[]} points */
function createBezierEasing([x1, y1, x2, y2]) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  /** @param {number} t */
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  /** @param {number} t */
  const slopeX = (t) => (3 * ax * t + 2 * bx) * t + cx;

  return (/** @type {number} */ progress) => {
    let t = progress;

    // Newton's method finds the curve's t for this x; eight steps is well under a pixel.
    for (let step = 0; step < 8; step++) {
      const error = sampleX(t) - progress;
      const slope = slopeX(t);

      if (Math.abs(error) < 1e-6 || slope === 0) break;

      t -= error / slope;
    }

    t = Math.min(1, Math.max(0, t));

    return ((ay * t + by) * t + cy) * t;
  };
}

/**
 * The stops of a `linear()` curve, each at its own percentage or spread evenly between its
 * neighbours, as CSS places them.
 *
 * @param {string} body
 */
function readLinearStops(body) {
  const stops = body.split(",").map((stop) => {
    const [output, position] = stop.trim().split(/\s+/);

    return {
      output: Number(output),
      input: position === undefined ? null : Number.parseFloat(position) / 100
    };
  });

  if (stops[0].input === null) stops[0].input = 0;
  if (stops[stops.length - 1].input === null) stops[stops.length - 1].input = 1;

  for (let start = 0; start < stops.length;) {
    let end = start + 1;

    while (end < stops.length && stops[end].input === null) end++;

    const from = /** @type {number} */ (stops[start].input);
    const to = /** @type {number} */ (stops[end]?.input ?? from);

    for (let index = start + 1; index < end; index++) {
      stops[index].input = from + ((to - from) * (index - start)) / (end - start);
    }

    start = end;
  }

  return stops.map((stop) => ({ input: /** @type {number} */ (stop.input), output: stop.output }));
}

/** @param {string} body */
function createLinearEasing(body) {
  const stops = readLinearStops(body);

  return (/** @type {number} */ t) => {
    if (t <= stops[0].input) return stops[0].output;

    for (let index = 1; index < stops.length; index++) {
      const previous = stops[index - 1];
      const next = stops[index];

      if (t <= next.input) {
        const span = next.input - previous.input;

        if (span <= 0) return next.output;

        return previous.output + ((next.output - previous.output) * (t - previous.input)) / span;
      }
    }

    return stops[stops.length - 1].output;
  };
}

/**
 * A CSS easing (`cubic-bezier()`, `linear()` or a keyword) as a function Svelte transitions take.
 * One it can't read eases linearly.
 *
 * @param {string} value
 * @returns {MotionEasing}
 */
export function createMotionEasing(value) {
  const css = value.trim().replace(/\s+/g, " ");
  const cached = EASING_CACHE.get(css);

  if (cached) return cached;

  const resolved = KEYWORD_EASINGS[/** @type {keyof typeof KEYWORD_EASINGS} */ (css)] ?? css;
  const bezier = resolved.match(/^cubic-bezier\(([^)]+)\)$/);
  const linear = resolved.match(/^linear\(([^)]+)\)$/);
  /** @type {MotionEasing} */
  let easing = (t) => t;

  if (bezier) easing = createBezierEasing(bezier[1].split(",").map(Number));
  else if (linear) easing = createLinearEasing(linear[1]);

  EASING_CACHE.set(css, easing);
  return easing;
}

/**
 * What a token resolves to on `node` now: a spring's settling time and curve, or a duration on the
 * shared ease-out. `easing` is for Svelte transitions, `css` for the Web Animations API. An element
 * no longer in the page computes no style, so it reads the page's own tokens: an empty easing makes
 * `animate()` throw.
 *
 * @param {Element} node
 * @param {{ duration?: MotionDuration; spring?: MotionSpring }} [timing]
 */
export function readMotionTiming(node, { duration = "base", spring } = {}) {
  const style = getComputedStyle(node.isConnected ? node : document.documentElement);
  let duration_value = style.getPropertyValue(`--motion-duration-${duration}`);
  let easing_value = style.getPropertyValue("--motion-ease-out");

  if (spring) {
    duration_value = style.getPropertyValue(`--motion-spring-${spring}-duration`);
    easing_value = style.getPropertyValue(`--motion-spring-${spring}`);
  }

  return {
    duration: parseMotionDuration(duration_value),
    easing: createMotionEasing(easing_value),
    css: easing_value.trim()
  };
}

/**
 * `--motion-rise` in pixels.
 *
 * @param {Element} node
 */
export function readMotionRise(node) {
  const value = getComputedStyle(node).getPropertyValue("--motion-rise").trim();
  const amount = Number.parseFloat(value);

  if (!Number.isFinite(amount)) return 0;
  if (value.endsWith("rem")) {
    return amount * Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  }

  return amount;
}

/**
 * Fades on a duration token.
 *
 * @param {Element} node
 * @param {{ duration?: MotionDuration; delay?: number }} [options]
 */
export function motionFade(node, { duration = "base", delay = 0 } = {}) {
  const timing = readMotionTiming(node, { duration });

  return fade(node, { delay, duration: timing.duration, easing: timing.easing });
}

/**
 * Fades while it travels: `--motion-rise` from below (or above), or `x` and `y` pixels for a panel
 * that slides in from an edge. On a spring it settles with the spring; under reduced motion it only
 * fades, on the duration token.
 *
 * @param {Element} node
 * @param {{
 *   duration?: MotionDuration;
 *   spring?: MotionSpring;
 *   riseFrom?: "below" | "above";
 *   x?: number;
 *   y?: number;
 *   opacity?: number;
 *   delay?: number;
 * }} [options]
 */
export function motionFly(
  node,
  { duration = "base", spring, riseFrom = "below", x = 0, y, opacity = 0, delay = 0 } = {}
) {
  const is_still = prefersReducedMotion.current;
  const timing = readMotionTiming(node, is_still ? { duration } : { duration, spring });
  let travel_y = y ?? readMotionRise(node);

  if (y === undefined && riseFrom === "above") travel_y = -travel_y;

  return fly(node, {
    delay,
    duration: timing.duration,
    easing: timing.easing,
    x: is_still ? 0 : x,
    y: is_still ? 0 : travel_y,
    opacity
  });
}

/**
 * Grows from `--motion-scale-from` while it fades, from the element's `transform-origin` (a menu
 * sets its corner by the trigger), and rises `y` pixels when given. On a spring it settles with the
 * spring; under reduced motion it only fades, on the duration token.
 *
 * @param {Element} node
 * @param {{ duration?: MotionDuration; spring?: MotionSpring; y?: number; delay?: number }} [options]
 */
export function motionScale(node, { duration = "quick", spring, y = 0, delay = 0 } = {}) {
  const is_still = prefersReducedMotion.current;
  const timing = readMotionTiming(node, is_still ? { duration } : { duration, spring });
  const style = getComputedStyle(node);
  const start = Number.parseFloat(style.getPropertyValue("--motion-scale-from"));
  const from = Number.isFinite(start) ? start : 1;
  const travel_y = is_still ? 0 : y;
  const transform = style.transform === "none" ? "" : style.transform;

  return {
    delay,
    duration: timing.duration,
    easing: timing.easing,
    css: (/** @type {number} */ t, /** @type {number} */ u) =>
      `transform: ${transform} translateY(${u * travel_y}px) scale(${from + (1 - from) * t}); opacity: ${t}`
  };
}

/**
 * Glides a keyed item to its new place on a spring, which lands at once under reduced motion.
 *
 * @param {Element} node
 * @param {{ from: DOMRect; to: DOMRect }} rects
 * @param {{ spring?: MotionSpring }} [options]
 */
export function motionFlip(node, rects, { spring = "smooth" } = {}) {
  const timing = readMotionTiming(node, { spring });

  return flip(node, rects, { duration: timing.duration, easing: timing.easing });
}

/**
 * Morphs an element into its new content: its width springs from the old content's to the new one's
 * while its children fade in. Called once the content changed, with the width measured before it
 * did; under reduced motion it lands at once. Returns the width's spring, or null when the width
 * holds.
 *
 * @param {HTMLElement} node
 * @param {number} width_before
 * @returns {Animation | null}
 */
export function motionMorph(node, width_before) {
  if (prefersReducedMotion.current) return null;

  // A morph still running is retargeted from the width it shows now, which width_before holds, so
  // the new content's width is measured without it.
  for (const animation of node.getAnimations()) animation.cancel();

  const width_after = node.getBoundingClientRect().width;
  const spring = readMotionTiming(node, { spring: "snappy" });
  const fade = readMotionTiming(node, { duration: "base" });
  let width_spring = null;

  if (Math.abs(width_after - width_before) >= 1) {
    width_spring = node.animate([{ width: `${width_before}px` }, { width: `${width_after}px` }], {
      duration: spring.duration,
      easing: spring.css
    });
  }

  for (const child of Array.from(node.children)) {
    for (const animation of child.getAnimations()) {
      if (animation.id === MORPH_FADE_ID) animation.cancel();
    }

    // Each child fades in to its own opacity, so one resting hidden (a hover's tint) stays hidden.
    const opacity = getComputedStyle(child).opacity;
    const fade_in = child.animate([{ opacity: 0 }, { opacity }], {
      duration: fade.duration,
      easing: fade.css
    });

    fade_in.id = MORPH_FADE_ID;
  }

  return width_spring;
}

/**
 * Opens or closes to its height, or to its width along `x`; under reduced motion it fades in place
 * instead.
 *
 * @param {Element} node
 * @param {{ duration?: MotionDuration; delay?: number; axis?: "x" | "y" }} [options]
 */
export function motionSlide(node, { duration = "gentle", delay = 0, axis = "y" } = {}) {
  const timing = readMotionTiming(node, { duration });

  if (prefersReducedMotion.current) {
    return fade(node, { delay, duration: timing.duration, easing: timing.easing });
  }

  return slide(node, { delay, duration: timing.duration, easing: timing.easing, axis });
}

/**
 * Opens or closes an element to the height a change leaves it, on the gentle token: measured before
 * `change` runs and again a frame after. Under reduced motion it jumps there.
 *
 * @param {HTMLElement | undefined} node
 * @param {() => void} change
 */
export async function motionHeightChange(node, change) {
  if (!node || prefersReducedMotion.current) {
    change();
    return;
  }

  const from = node.getBoundingClientRect().height;

  change();
  await new Promise((resolve) => requestAnimationFrame(resolve));

  const to = node.getBoundingClientRect().height;
  const timing = readMotionTiming(node, { duration: "gentle" });

  node.animate([{ height: `${from}px` }, { height: `${to}px` }], {
    duration: timing.duration,
    easing: timing.css
  });
}
