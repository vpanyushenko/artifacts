import { X_CHAR_PX } from "./axis.js";

/** From the rim to each axis label's anchor. */
export const RADAR_LABEL_OFFSET_PX = 16;

/** Room kept between an axis label and the edge of the view. */
const RADAR_LABEL_EDGE_PX = 8;

/** Room around the rim when no label asks for more, above and below it too. */
const RADAR_RIM_MARGIN_PX = 52;

/** The plot's width when its labels fit beside the largest circle. */
const RADAR_PLOT_WIDTH_PX = 400;

const RADAR_MAX_RADIUS_PX = RADAR_PLOT_WIDTH_PX / 2 - RADAR_RIM_MARGIN_PX;

const RADAR_MIN_RADIUS_PX = 64;

/**
 * Axis `index` of `count`, as an angle starting at 12 o'clock and running clockwise.
 *
 * @param {number} index
 * @param {number} count
 */
export function getRadarAxisAngle(index, count) {
  return count > 0 ? ((Math.PI * 2) / count) * index - Math.PI / 2 : -Math.PI / 2;
}

/**
 * A label on the right of the plot starts at its anchor, one on the left ends there, and one at the
 * top or bottom is centred on it.
 *
 * @param {number} angle
 * @returns {"start" | "end" | "middle"}
 */
export function getRadarLabelAnchor(angle) {
  const x = Math.cos(angle);

  if (x < -0.1) return "end";
  if (x > 0.1) return "start";

  return "middle";
}

/**
 * Each axis label's width, estimated as the x axis estimates its labels.
 *
 * @param {string[]} axes
 */
function estimateLabelWidths(axes) {
  return axes.map((axis) => axis.length * X_CHAR_PX);
}

/**
 * How wide the plot may grow: wide enough for every axis label to sit whole beside the largest
 * circle, and never narrower than the plain plot. Long labels widen the plot before they shrink the
 * circle.
 *
 * @param {{ axes: string[] }} options
 */
export function resolveRadarMaxWidth({ axes }) {
  const label_widths = estimateLabelWidths(axes);
  let half = RADAR_PLOT_WIDTH_PX / 2;

  axes.forEach((_, index) => {
    const angle = getRadarAxisAngle(index, axes.length);
    const anchor = getRadarLabelAnchor(angle);
    const reach = (RADAR_MAX_RADIUS_PX + RADAR_LABEL_OFFSET_PX) * Math.abs(Math.cos(angle));
    const extent = anchor === "middle" ? label_widths[index] / 2 : reach + label_widths[index];

    half = Math.max(half, extent + RADAR_LABEL_EDGE_PX);
  });

  return Math.ceil(half * 2);
}

/**
 * The radius, height and horizontal view a radar `width` wide needs so every axis label reads
 * whole. The circle stays at its largest while the labels fit beside it, shrinks once the width is
 * spent, and at its minimum the view widens past the plot instead, which scales the whole chart
 * down rather than cutting a label off. The height follows the circle, so a shrunk circle leaves no
 * empty band above and below it.
 *
 * @param {{ width: number; axes: string[] }} options
 * @returns {{ radius: number; height: number; viewX: number; viewWidth: number }}
 */
export function resolveRadarLayout({ width, axes }) {
  const half = width / 2;
  const label_widths = estimateLabelWidths(axes);

  let radius = Math.min(RADAR_MAX_RADIUS_PX, half - RADAR_RIM_MARGIN_PX);

  axes.forEach((_, index) => {
    const angle = getRadarAxisAngle(index, axes.length);

    if (getRadarLabelAnchor(angle) === "middle") return;

    const room = half - RADAR_LABEL_EDGE_PX - label_widths[index];

    radius = Math.min(radius, room / Math.abs(Math.cos(angle)) - RADAR_LABEL_OFFSET_PX);
  });

  radius = Math.max(RADAR_MIN_RADIUS_PX, radius);

  let overflow_left = 0;
  let overflow_right = 0;

  axes.forEach((_, index) => {
    const angle = getRadarAxisAngle(index, axes.length);
    const anchor = getRadarLabelAnchor(angle);
    let start = half + (radius + RADAR_LABEL_OFFSET_PX) * Math.cos(angle);

    if (anchor === "end") start -= label_widths[index];
    else if (anchor === "middle") start -= label_widths[index] / 2;

    overflow_left = Math.max(overflow_left, RADAR_LABEL_EDGE_PX - start);
    overflow_right = Math.max(
      overflow_right,
      start + label_widths[index] - (width - RADAR_LABEL_EDGE_PX)
    );
  });

  return {
    radius,
    height: 2 * (radius + RADAR_RIM_MARGIN_PX),
    viewX: 0 - overflow_left,
    viewWidth: width + overflow_left + overflow_right
  };
}
