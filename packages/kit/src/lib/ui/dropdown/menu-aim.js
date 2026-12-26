// A pointer heading for an open sublist across the rows of its menu. From where it is, the sublist
// is the triangle to the corners of its near edge: a move that stays inside the triangle from the
// pointer's last point is on its way there. The gap between the menu and the sublist counts as the
// sublist.

/** @typedef {{ x: number; y: number }} AimPoint */
/** @typedef {{ left: number; right: number; top: number; bottom: number }} AimBox */

/** Moves shorter than this are a hand's tremble, neither toward the sublist nor away. */
export const AIM_TREMBLE_PX = 2;

/**
 * The triangle from `apex` to the corners of the sublist's edge nearest it: its left edge for a
 * sublist on the right, its right edge for one on the left.
 *
 * @param {AimPoint} apex
 * @param {AimBox} sublist
 * @returns {[AimPoint, AimPoint, AimPoint]}
 */
export function readAimTriangle(apex, sublist) {
  const edge_x = sublist.left >= apex.x ? sublist.left : sublist.right;

  return [apex, { x: edge_x, y: sublist.top }, { x: edge_x, y: sublist.bottom }];
}

/**
 * The strip between the menu and its sublist, as tall as the sublist.
 *
 * @param {AimBox} menu
 * @param {AimBox} sublist
 * @returns {AimBox}
 */
export function readAimBridge(menu, sublist) {
  const is_on_right = sublist.left >= menu.right - 1;

  return {
    left: is_on_right ? menu.right : sublist.right,
    right: is_on_right ? sublist.left : menu.left,
    top: sublist.top,
    bottom: sublist.bottom
  };
}

/**
 * @param {AimPoint} point
 * @param {AimBox} box
 */
export function isInBox(point, box) {
  return point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
}

/**
 * Whether `point` is inside the triangle or on its edge.
 *
 * @param {AimPoint} point
 * @param {[AimPoint, AimPoint, AimPoint]} triangle
 */
export function isInTriangle(point, [a, b, c]) {
  /** @type {(p: AimPoint, q: AimPoint, r: AimPoint) => number} */
  const side = (p, q, r) => (p.x - r.x) * (q.y - r.y) - (q.x - r.x) * (p.y - r.y);
  const sides = [side(point, a, b), side(point, b, c), side(point, c, a)];

  return !(sides.some((value) => value < 0) && sides.some((value) => value > 0));
}

/**
 * Whether a move to `point` from `apex` is still on its way to the sublist: in the gap beside it, a
 * tremble, or inside the triangle from the apex to its near edge.
 *
 * @param {{ point: AimPoint; apex: AimPoint; menu: AimBox; sublist: AimBox }} aim
 */
export function isAimingAt({ point, apex, menu, sublist }) {
  if (isInBox(point, readAimBridge(menu, sublist))) return true;
  if (Math.hypot(point.x - apex.x, point.y - apex.y) < AIM_TREMBLE_PX) return true;

  return isInTriangle(point, readAimTriangle(apex, sublist));
}
