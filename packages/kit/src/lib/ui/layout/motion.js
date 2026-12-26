import { prefersReducedMotion } from "svelte/motion";

// The nav edge (CSS) and a pushing panel's edge (Svelte, timed by readMotionTiming's gentle) both
// move on the gentle duration and the shared ease-out, so they sit on the same pixel in every frame.
export const PANEL_MOTION_TRANSITION = "var(--motion-duration-gentle) var(--motion-ease-out)";

/**
 * Whether the shell's panels move now: never on its first render, nor under reduced motion.
 *
 * @param {{ just_mounted?: boolean } | undefined} context
 */
export function isPanelMotionOn(context) {
  return !context?.just_mounted && !prefersReducedMotion.current;
}

/**
 * Slides a panel that pushes the nav in from the window edge it is pinned to, by exactly its own
 * width and without a fade, so its inner edge tracks the nav edge moving beside it.
 *
 * @param {Element} _node
 * @param {{ edge: "left" | "right"; duration: number; easing?: (t: number) => number }} params
 * @returns {import("svelte/transition").TransitionConfig}
 */
export function slidePanelFromEdge(_node, { edge, duration, easing }) {
  const direction = edge === "left" ? -1 : 1;

  return {
    duration,
    easing,
    css: (_t, u) => `transform: translateX(${direction * u * 100}%)`
  };
}
