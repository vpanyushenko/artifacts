const FOLLOW_AT_BOTTOM_PX = 8;

// A wheel gesture is a run of wheels one way with no pause this long between them, as the kit's
// reader scrolls latch one (utils/reader-scrolls.js): a trackpad's momentum, after the fingers leave
// it, carries on the swipe it follows, and never turns back.
const WHEEL_GESTURE_IDLE_MS = 400;

// Momentum comes every frame, and only slows. A wheel after a pause this long, no smaller than the
// one before it, is a new push (a mouse's next notch), well inside a gesture's 400 ms.
const MOMENTUM_GAP_MS = 100;

/**
 * Tells the wheel gestures apart: `note(now, delta_y)` takes a wheel's time and its deltaY and
 * answers when the gesture it belongs to began: its own time when the last wheel came
 * WHEEL_GESTURE_IDLE_MS or more before, or went the other way, or came MOMENTUM_GAP_MS or more
 * before and was no bigger, none of which momentum ever does.
 */
export function createWheelGesture() {
  let began_at = -Infinity;
  let last_at = -Infinity;
  let last_size = 0;
  let direction = 0;

  return {
    /** @param {number} now @param {number} delta_y @returns {number} */
    note(now, delta_y) {
      const way = Math.sign(delta_y);
      const size = Math.abs(delta_y);
      const is_turning = way !== 0 && direction !== 0 && way !== direction;
      const is_new_push = now - last_at >= MOMENTUM_GAP_MS && size >= last_size;

      if (now - last_at >= WHEEL_GESTURE_IDLE_MS || is_turning || is_new_push) {
        began_at = now;
        direction = way;
      } else if (direction === 0) {
        direction = way;
      }

      last_at = now;
      last_size = size;

      return began_at;
    }
  };
}

/**
 * Whether a chat thread keeps following its newest content after a scroll event. Only an input
 * gesture pauses following; layout changes can also move `scrollTop` upward, so a thread that is
 * following stays on. A paused thread resumes once the reader scrolls down to the bottom.
 *
 * @param {{
 *   isFollowing: boolean;
 *   previousScrollTop: number;
 *   container: Pick<HTMLElement, "scrollTop" | "scrollHeight" | "clientHeight">;
 *   previousScrollDistance: number;
 * }} options
 */
export function shouldFollowChatScroll({
  isFollowing,
  previousScrollTop,
  container,
  previousScrollDistance
}) {
  const max_scroll_top = Math.max(0, container.scrollHeight - container.clientHeight);
  const scroll_top = Math.max(0, Math.min(container.scrollTop, max_scroll_top));
  const previous_top = Math.max(0, Math.min(previousScrollTop, max_scroll_top));
  const distance_from_bottom = max_scroll_top - scroll_top;

  return (
    isFollowing ||
    (scroll_top > previous_top &&
      distance_from_bottom <= previousScrollDistance - 1 &&
      distance_from_bottom <= FOLLOW_AT_BOTTOM_PX)
  );
}
