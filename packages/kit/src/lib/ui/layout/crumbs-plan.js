/**
 * @template {{ id: string }} T
 * @typedef {{ type: "crumb"; config: T } | { type: "ellipsis" }} CrumbPlanItem
 */

/**
 * @template {{ id: string }} T
 * @typedef {{
 *   visible: CrumbPlanItem<T>[];
 *   folded: T[];
 *   isCrowded?: boolean;
 *   isLeafPending?: boolean;
 * }} CrumbPlan
 */

/**
 * `floors` holds what each crumb keeps when it is cut, as laid out: its mark and the first word of
 * its label, then an ellipsis (see readCrumbFloorLabel).
 *
 * @typedef CrumbPlanSpace
 * @type {{
 *   widths: Record<string, number>;
 *   floors: Record<string, number>;
 *   containerWidth: number;
 *   chevronWidth: number;
 *   ellipsisWidth: number;
 *   collapse: "start" | "middle" | "end";
 *   pinRoot: boolean;
 * }}
 */

/**
 * The label a cut crumb keeps: its first word, then an ellipsis, so an issue's number stays whole
 * while its title goes.
 *
 * @param {string} label
 * @returns {string}
 */
export function readCrumbFloorLabel(label) {
  const [first_word = ""] = label.trim().split(/\s+/);

  return `${first_word}…`;
}

/**
 * Decides which crumbs stay visible and which fold into the overflow menu. Only the last crumb is
 * ever cut, and never below its floor while an earlier crumb could still fold: when the crumbs that
 * `collapse` and `pinRoot` keep leave it less, those fold too and the plan is `isCrowded`.
 * `isCrowdingAllowed` keeps them instead, for a last crumb that may go itself.
 *
 * @template {{ id: string }} T
 * @param {CrumbPlanSpace & { trail: T[]; isCrowdingAllowed?: boolean }} options
 * @returns {CrumbPlan<T>}
 */
export function planCrumbTrail({
  trail,
  widths,
  floors,
  containerWidth,
  chevronWidth,
  ellipsisWidth,
  collapse,
  pinRoot,
  isCrowdingAllowed = false
}) {
  const n = trail.length;

  if (n === 0) return { visible: [], folded: [] };

  const w = trail.map((c) => widths[c.id] ?? 0);
  const last_floor = floors[trail[n - 1]?.id ?? ""] ?? 0;
  const allIdx = [...Array(n).keys()];

  /** @param {number[]} idx */
  function asCrumbs(idx) {
    /** @type {CrumbPlanItem<T>[]} */
    const items = [];

    for (const i of idx) {
      const config = trail[i];

      if (config) items.push({ type: "crumb", config });
    }

    return items;
  }

  // Not measured yet or no container: show everything (no fold).
  if (w.some((x) => x === 0) || last_floor === 0 || containerWidth === 0) {
    return { visible: asCrumbs(allIdx), folded: [] };
  }

  // The last crumb is budgeted at its floor, one pixel over for rounding, rather than its whole
  // label, so a long title is cut instead of folding crumbs it didn't need to.
  const last_reserve = Math.min(w[n - 1], last_floor + 1);

  /** @param {number[]} kept The visible crumbs, in trail order, the last one among them */
  function fits(kept) {
    const has_ellipsis = kept.length < n;
    const item_count = kept.length + (has_ellipsis ? 1 : 0);
    const crumbs_width = kept.reduce((sum, i) => sum + (i === n - 1 ? last_reserve : w[i]), 0);

    return (
      crumbs_width + (has_ellipsis ? ellipsisWidth : 0) + (item_count - 1) * chevronWidth <=
      containerWidth
    );
  }

  /** @param {number[]} kept */
  function planKept(kept) {
    /** @type {CrumbPlanItem<T>[]} */
    const visible = [];
    const folded = [];

    for (const i of allIdx) {
      const config = trail[i];

      if (!config) continue;

      if (kept.includes(i)) {
        visible.push({ type: "crumb", config });
      } else {
        // The folded crumbs are one run, so the ellipsis stands where it starts.
        if (folded.length === 0) visible.push({ type: "ellipsis" });

        folded.push(config);
      }
    }

    return { visible, folded };
  }

  if (fits(allIdx)) return planKept(allIdx);

  /** @param {number} keep_start Leading crumbs to keep before the trailing ones that fit */
  function keepTrailing(keep_start) {
    const start = allIdx.slice(0, keep_start);
    const tail = [n - 1];

    for (let i = n - 2; i >= keep_start; i--) {
      if (!fits([...start, i, ...tail])) break;

      tail.unshift(i);
    }

    return [...start, ...tail];
  }

  let kept = [n - 1];

  if (collapse === "end") {
    const head = [];

    for (let i = 0; i < n - 1; i++) {
      if (!fits([...head, i, n - 1]) && (head.length > 0 || !isCrowdingAllowed)) break;

      head.push(i);
    }

    kept = [...head, n - 1];
  } else {
    kept = keepTrailing(collapse === "middle" || pinRoot ? 1 : 0);

    if (!fits(kept) && !isCrowdingAllowed) kept = keepTrailing(0);
  }

  const plan = planKept(kept);
  const is_pinned_root_folded =
    collapse !== "end" && (collapse === "middle" || pinRoot) && !kept.includes(0);

  const is_head_empty = collapse === "end" && kept.length === 1 && n > 1;

  if (is_pinned_root_folded || is_head_empty || !fits(kept)) return { ...plan, isCrowded: true };

  return plan;
}

/**
 * Plans the trail with the current-page leaf at its end, or without it when the leaf, as laid out,
 * gets less than its floor. The leaf repeats the page title, so it goes before the crumbs that
 * `collapse` keeps fold for it.
 *
 * Only layout can say whether it fits, because a bar that sizes to its content grows to fit the
 * leaf while a fixed bar squeezes it. Until `leafRenderedWidth` arrives the plan includes the leaf
 * with `isLeafPending`, and the trail lays it out invisibly, so a leaf that is about to go never
 * paints.
 *
 * @template {{ id: string }} T
 * @param {CrumbPlanSpace & { ancestors: T[]; leaf: T | null; leafRenderedWidth?: number }} options
 * @returns {CrumbPlan<T>}
 */
export function planCrumbTrailWithLeaf({ ancestors, leaf, leafRenderedWidth, ...space }) {
  if (!leaf) return planCrumbTrail({ trail: ancestors, ...space });

  const plan = planCrumbTrail({ trail: [...ancestors, leaf], ...space, isCrowdingAllowed: true });
  const leafWidth = space.widths[leaf.id] ?? 0;
  const leafFloor = space.floors[leaf.id] ?? 0;

  if (leafWidth === 0 || leafFloor === 0 || leafRenderedWidth === undefined) {
    return { ...plan, isLeafPending: true };
  }

  // One pixel of slack absorbs rounding between the measured label and the laid-out one.
  if (leafRenderedWidth >= Math.min(leafWidth, leafFloor) - 1) return plan;

  return planCrumbTrail({ trail: ancestors, ...space });
}
