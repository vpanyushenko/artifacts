/**
 * How a container pads its sides, which its parts (a card's header, body and footer, a table's
 * first and last cells, a dropdown's edge) read through two CSS variables: `even`, each part's own
 * padding; `tight`, 6px on both sides; `tight-left` or `tight-right`, 6px on that side alone. A
 * container sets both variables, so a card or a dropdown inside a tight one starts even again; a
 * table takes its container's unless it is given its own.
 *
 * @typedef {"even" | "tight" | "tight-left" | "tight-right"} Padding
 */

/** A tight side: as far as a small control sits from the top and bottom of a 36px row. */
export const TIGHT_PADDING = "0.375rem";

/**
 * The value of each side's variable; `initial` leaves a part its own padding.
 *
 * @param {Padding} padding
 * @returns {{ left: string; right: string }}
 */
export function readPaddingSides(padding) {
  return {
    left: padding === "tight" || padding === "tight-left" ? TIGHT_PADDING : "initial",
    right: padding === "tight" || padding === "tight-right" ? TIGHT_PADDING : "initial"
  };
}
