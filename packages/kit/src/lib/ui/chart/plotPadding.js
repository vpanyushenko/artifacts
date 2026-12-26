/**
 * The cartesian plot's gutters. An uptime strip aligned to a plot uses the same edges, so its cells
 * sit under the buckets they describe.
 */
export const PLOT_PADDING = { top: 8, right: 16, bottom: 20, left: 40 };

/** How far from the plot a y label ends: AxisY's `x` and `dx`. */
const Y_LABEL_OFFSET_PX = 6;

/**
 * How far an x label keeps from the y axis's labels. The lowest y label sits on the plot's bottom
 * edge, level with the x labels under it, so the first x label would otherwise run into it.
 */
export const X_LABEL_CORNER_GAP_PX = 8;

/**
 * The gutter a y axis needs for its widest label, never narrower than the 40px default, so a long
 * label such as "5,000h" stays inside the chart instead of hanging past its edge.
 *
 * @param {number} label_width_px
 * @returns {number}
 */
export function fitYLabelGutter(label_width_px) {
  return Math.max(PLOT_PADDING.left, Math.ceil(label_width_px + Y_LABEL_OFFSET_PX + 2));
}

/**
 * How far an x label may start left of the plot's left edge: into the gutter when no y axis draws
 * there, and otherwise only to the corner gap from the y labels, which can mean starting inside the
 * plot.
 *
 * @param {{ gutter: number; hasYLabels: boolean }} options
 * @returns {number}
 */
export function readXLabelLeftRoom({ gutter, hasYLabels }) {
  return hasYLabels ? Y_LABEL_OFFSET_PX - X_LABEL_CORNER_GAP_PX : gutter;
}

/**
 * How far a band axis's slots start right of the plot's left edge, so the first label, centred on
 * the first slot, starts no further left than `leftRoom` allows. Narrow slots move over rather than
 * the label moving off its column. Never more than half the plot.
 *
 * @param {{ width: number; count: number; firstLabelPx: number; leftRoom: number }} options
 * @returns {number}
 */
export function fitBandLeftInset({ width, count, firstLabelPx, leftRoom }) {
  if (count <= 0 || width <= 0 || firstLabelPx <= 0) return 0;

  // The first slot's middle sits this share of the slots' width in from where they start.
  const share = 1 / (2 * count);
  const needed = (firstLabelPx / 2 - leftRoom - width * share) / (1 - share);

  return Math.min(width / 2, Math.max(0, Math.ceil(needed)));
}
