import { motionEnabled } from "./motion.svelte.js";
import { resolveCenteredTooltipTranslate } from "./tooltipPlacement.js";

/**
 * Persistent, cell-anchored tooltip positioning shared by cell-based charts (Uptime, Calendar). One
 * tooltip element lives for the whole hover session and glides between cell anchor points; the side
 * is measured against the real tooltip size and only flips when the current side stops fitting, so
 * it never jitters or leaves the screen.
 *
 * @param {number} [gap=8] Distance in px between the anchor point and the tooltip. Default is `8`
 * @param {number} [overflow_allowance=0] How far above the container top (px) the tooltip may
 *   extend before flipping below the anchor. Default is `0`
 * @param {() => import("./chart.d.ts").ChartMotion} [motion]
 */
export function createCellTooltip(
  gap = 8,
  overflow_allowance = 0,
  motion = () => /** @type {import("./chart.d.ts").ChartMotion} */ ("smooth")
) {
  /** @type {"left" | "right" | "center"} */
  let side = $state("right");
  /** @type {HTMLDivElement | undefined} */
  let ref = $state();
  // Reactive so a post-mount measurement re-runs style() consumers.
  let cached_width = $state(0);
  let cached_height = $state(0);
  /** @type {number | null} */
  let last_anchor_x = null;
  /** @type {number | null} */
  let last_container_width = null;
  /** @type {ResizeObserver | undefined} */
  let observer;

  function measure() {
    if (ref && ref.offsetWidth > 0) {
      cached_width = ref.offsetWidth;
      cached_height = ref.offsetHeight;
    }
  }

  function evaluateSide() {
    if (last_anchor_x === null || last_container_width === null) return;

    const tw = cached_width;
    const fits_left = last_anchor_x >= tw + gap;
    const fits_right = last_container_width - last_anchor_x >= tw + gap;

    if ((side === "left" && fits_left) || (side === "right" && fits_right)) {
      // Keep the current side while it still fits — avoids jittery flip-flopping.
    } else if (fits_right) side = "right";
    else if (fits_left) side = "left";
    else side = "center";
  }

  return {
    get ref() {
      return ref;
    },
    set ref(el) {
      ref = el;
      // Tear down any observer from a prior element before wiring up the new one (or leaving none
      // once the tooltip unmounts and ref goes undefined).
      observer?.disconnect();
      observer = undefined;
      // The element mounts AFTER the first update() ran with size 0 — re-measure and
      // re-evaluate so the very first hover already picks a side that fits.
      measure();
      evaluateSide();

      if (el) {
        // A later cell can change the tooltip size; re-evaluate its side after layout updates.
        observer = new ResizeObserver(() => {
          measure();
          evaluateSide();
        });

        observer.observe(el);
      }
    },

    /**
     * Re-evaluate which side of the anchor the tooltip should sit on.
     *
     * @param {number} anchor_x X of the anchor point, relative to the positioning container.
     * @param {number} container_width
     */
    update(anchor_x, container_width) {
      last_anchor_x = anchor_x;
      last_container_width = container_width;
      evaluateSide();
    },

    /**
     * Inline style anchoring the tooltip at the cell, preferring above (top_y) and flipping below
     * (bottom_y) when above would overflow the container top past the allowance. Transitions make
     * it glide between anchors instead of popping.
     *
     * @param {number} anchor_x
     * @param {number} top_y Y of the anchor's top edge, relative to the container.
     * @param {number} bottom_y Y of the anchor's bottom edge, relative to the container.
     * @returns {string}
     */
    style(anchor_x, top_y, bottom_y) {
      const flips_below = cached_height > 0 && top_y - gap - cached_height < -overflow_allowance;
      const top = flips_below ? bottom_y + gap : top_y - gap;
      const ty = flips_below ? "0" : "-100%";

      let css;

      if (side === "left")
        css = `left: ${anchor_x - gap}px; transform: translateY(${ty}) translateX(-100%);`;
      else if (side === "right")
        css = `left: ${anchor_x + gap}px; transform: translateY(${ty}) translateX(0);`;
      else {
        const translate = resolveCenteredTooltipTranslate({
          anchorX: anchor_x,
          containerWidth: last_container_width
        });

        css = `left: ${anchor_x}px; transform: translateY(${ty}) ${translate};`;
      }

      return `top: ${top}px; ${css} transition: ${motionEnabled(motion) ? "left 0.15s ease, top 0.15s ease, transform 0.15s ease" : "none"};`;
    }
  };
}
