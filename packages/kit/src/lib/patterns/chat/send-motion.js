import { prefersReducedMotion } from "svelte/motion";
import { readMotionTiming } from "../../utils/motion.js";

/**
 * What a send moves. The bubble the person's text becomes pops in from its bottom-right corner, and
 * the thread glides to it in one motion with the composer settling back, instead of dropping and
 * then jumping. What sends (the composer on Enter, a question card on submit) marks the send; the
 * next bubble on the person's side and the thread then take it.
 */

// A bubble or a resize later than this after a send came from something else.
export const SEND_MOTION_TTL_MS = 1500;

/** @type {number | null} */
let pop_marked_at = null;
/** @type {Set<(now: number) => void>} */
const send_listeners = new Set();

/**
 * Marks that the person just sent something, and tells every listening thread.
 *
 * @param {number} [now]
 */
export function markSend(now = performance.now()) {
  pop_marked_at = now;

  for (const listener of send_listeners) listener(now);
}

/**
 * Whether the bubble asking is the one a fresh send just made. Answers yes once.
 *
 * @param {number} [now]
 */
export function takeSendPop(now = performance.now()) {
  const marked_at = pop_marked_at;

  pop_marked_at = null;

  return marked_at !== null && now - marked_at <= SEND_MOTION_TTL_MS;
}

/**
 * Calls `listener` at every send, for a thread to note where it stood. Returns the unsubscribe.
 *
 * @param {(now: number) => void} listener
 */
export function listenForSends(listener) {
  send_listeners.add(listener);

  return () => {
    send_listeners.delete(listener);
  };
}

/**
 * Pops a new bubble of the person's in from its bottom-right corner on the lively spring, once per
 * send. Under reduced motion it only fades in.
 *
 * @param {HTMLElement} bubble
 */
export function playSendPop(bubble) {
  if (!takeSendPop()) return;

  if (prefersReducedMotion.current) {
    const fade = readMotionTiming(bubble, { duration: "base" });

    bubble.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade.duration, easing: fade.css });
    return;
  }

  const pop = readMotionTiming(bubble, { spring: "lively" });

  bubble.animate(
    [
      { transformOrigin: "bottom right", transform: "scale(0.8)", opacity: 0 },
      { transformOrigin: "bottom right", transform: "scale(1)", opacity: 1, offset: 0.5 },
      { transformOrigin: "bottom right", transform: "scale(1)", opacity: 1 }
    ],
    { duration: pop.duration, easing: pop.css }
  );
}
