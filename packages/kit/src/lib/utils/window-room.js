// Pinch zoom shrinks visualViewport as an on-screen keyboard does, but covers nothing. Rounding
// leaves its scale a hair off 1 on some screens.
const ZOOMED_FROM = 1.01;
// A scroll bar along the window's bottom takes up to 17px of visualViewport; the bar iPadOS shows in
// a keyboard's place, with one plugged in, takes about 55.
const KEYBOARD_LEAST_PX = 40;

/**
 * The room a floating list has around what it hangs from, in the window's pixels.
 *
 * @typedef {object} RoomAround
 * @property {number} left The first pixel across that shows.
 * @property {number} right The first one past it that doesn't.
 * @property {number} top The first pixel down that shows.
 * @property {number} bottom The first one past it that doesn't.
 * @property {number} hang_above The edge a list above hangs from.
 * @property {number} hang_below The edge a list below hangs from.
 */

/**
 * The room there really is around `box`. An on-screen keyboard covers the window without making it
 * smaller, on iOS and in Android's Chrome: only visualViewport says what still shows. While one is
 * up, a box it covers gives the nearest edge that shows, so what hangs from it stays in view.
 *
 * With `within`, an area to stay in, the room is the part of it that shows, and a box past its edge
 * gives that edge. An area out of view altogether leaves the window's room.
 *
 * @param {{ top: number; bottom: number }} box
 * @param {{ left: number; top: number; right: number; bottom: number } | null} [within]
 * @returns {RoomAround}
 */
export function readRoomAround(box, within) {
  const room = readWindowRoom(box);

  if (!within) return room;

  const left = Math.max(room.left, within.left);
  const right = Math.min(room.right, within.right);
  const top = Math.max(room.top, within.top);
  const bottom = Math.min(room.bottom, within.bottom);

  if (right <= left || bottom <= top) return room;

  return {
    left,
    right,
    top,
    bottom,
    hang_above: Math.min(room.hang_above, bottom),
    hang_below: Math.max(room.hang_below, top)
  };
}

/**
 * @param {{ top: number; bottom: number }} box
 * @returns {RoomAround}
 */
function readWindowRoom(box) {
  const viewport = window.visualViewport;
  const room = {
    left: 0,
    right: window.innerWidth,
    top: 0,
    bottom: window.innerHeight,
    hang_above: box.top,
    hang_below: box.bottom
  };

  if (!viewport || viewport.scale >= ZOOMED_FROM) return room;
  if (window.innerHeight - viewport.height < KEYBOARD_LEAST_PX) return room;

  const top = Math.max(0, viewport.offsetTop);
  const bottom = Math.min(window.innerHeight, viewport.offsetTop + viewport.height);

  return {
    ...room,
    top,
    bottom,
    hang_above: Math.min(box.top, bottom),
    hang_below: Math.max(box.bottom, top)
  };
}

/**
 * Calls `onchange` as an on-screen keyboard comes, goes or moves the page, none of which resizes or
 * scrolls the window. Returns its stop.
 *
 * @param {() => void} onchange
 * @returns {() => void}
 */
export function watchWindowRoom(onchange) {
  const viewport = window.visualViewport;

  viewport?.addEventListener("resize", onchange);
  viewport?.addEventListener("scroll", onchange);

  return () => {
    viewport?.removeEventListener("resize", onchange);
    viewport?.removeEventListener("scroll", onchange);
  };
}
