import { curveLinear, curveMonotoneX, curveStep, line } from "d3-shape";

/** @typedef {{ from: number; to: number; y0: number; y1: number; y2: number; y3: number }} Segment */

/**
 * Records D3 geometry once per dataset/scale change. Hover follows the curve without SVG layout
 * reads.
 *
 * @template T
 * @param {{
 *   points: T[];
 *   x: (point: T) => number;
 *   y: (point: T) => number | null;
 *   curve?: import("./chart.d.ts").ChartCurve;
 * }} options
 */
export function createCurveGeometry({ points, x, y, curve = "smooth" }) {
  /** @type {Segment[]} */
  const segments = [];
  let previous_x = 0,
    previous_y = 0;

  /** @type {import("d3-shape").Line<T>} */
  const generator = line();
  const edge =
    generator
      .defined((point) => y(point) !== null)
      .x(x)
      .y((point) => y(point) ?? 0)
      .curve((context) => {
        const move = context.moveTo.bind(context);
        const straight = context.lineTo.bind(context);
        const cubic = context.bezierCurveTo.bind(context);

        context.moveTo = (next_x, next_y) => {
          segments.push({
            from: next_x,
            to: next_x,
            y0: next_y,
            y1: next_y,
            y2: next_y,
            y3: next_y
          });

          previous_x = next_x;
          previous_y = next_y;
          move(next_x, next_y);
        };

        context.lineTo = (next_x, next_y) => {
          const delta = (next_y - previous_y) / 3;

          segments.push({
            from: previous_x,
            to: next_x,
            y0: previous_y,
            y1: previous_y + delta,
            y2: next_y - delta,
            y3: next_y
          });

          previous_x = next_x;
          previous_y = next_y;
          straight(next_x, next_y);
        };

        context.bezierCurveTo = (x1, y1, x2, y2, next_x, next_y) => {
          segments.push({ from: previous_x, to: next_x, y0: previous_y, y1, y2, y3: next_y });
          previous_x = next_x;
          previous_y = next_y;
          cubic(x1, y1, x2, y2, next_x, next_y);
        };

        if (curve === "linear") return curveLinear(context);
        if (curve === "step") return curveStep(context);

        return curveMonotoneX(context);
      })(points) ?? "";

  /** @param {number} position @returns {number | null} */
  function yAt(position) {
    let low = 0,
      high = segments.length - 1;

    while (low < high) {
      const middle = Math.floor((low + high) / 2);

      if (segments[middle].to < position) low = middle + 1;
      else high = middle;
    }

    const segment = segments[low];

    if (!segment || position < segment.from || position > segment.to) return null;
    if (segment.from === segment.to) return segment.y3;

    // MonotoneX places its two controls at one third and two thirds of the x span.
    const t = (position - segment.from) / (segment.to - segment.from),
      u = 1 - t;

    return (
      u ** 3 * segment.y0 +
      3 * u ** 2 * t * segment.y1 +
      3 * u * t ** 2 * segment.y2 +
      t ** 3 * segment.y3
    );
  }

  return { edge, yAt };
}
