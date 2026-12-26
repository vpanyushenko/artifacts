type CssLengthUnit =
  | "px"
  | "rem"
  | "em"
  | "ch"
  | "ex"
  | "cap"
  | "ic"
  | "lh"
  | "rlh"
  | "vw"
  | "vh"
  | "vi"
  | "vb"
  | "vmin"
  | "vmax"
  | "svw"
  | "svh"
  | "lvw"
  | "lvh"
  | "dvw"
  | "dvh"
  | "cm"
  | "mm"
  | "Q"
  | "in"
  | "pc"
  | "pt";

export type CssLengthPercentage =
  | "0"
  | `${number}${CssLengthUnit | "%"}`
  | `calc(${string})`
  | `min(${string})`
  | `max(${string})`
  | `clamp(${string})`
  | `var(--${string})`;

/**
 * Track height. `small` is the original row indicator and stays the default; the larger sizes are
 * for a meter that IS the chart rather than an indicator beside a label.
 */
export type MeterSize = "small" | "medium" | "large";

/**
 * Which fill a single-value meter draws. `color` is the semantic fill from `METER_COLORS` and stays
 * the default. The two neutral tones drop the hue for a meter that sits beside other data, such as
 * a share column in a table: `neutral` is a mid gray that does not compete with gray-1000 text, and
 * `muted` is a quieter gray for an aggregate row such as a folded Other. Segments carry their own
 * colors and ignore the tone.
 */
export type MeterTone = "color" | "neutral" | "muted";

/**
 * One claim on the meter's `max`. Segments replace `value` and `color`, draw in array order, and
 * are never sorted: the order is the caller's statement about sequence, such as what is spent
 * before what is merely reserved.
 */
export type MeterSegment = {
  value: number;
  /** Shown on hover. */
  label?: string;
} & (
  | { color: import("../../utils/types.d.ts").Color; tone?: never }
  | {
      /**
       * A gray in place of a color, as a single meter's tone: `muted` for the quiet part of a
       * whole, such as lines moved or copied beside the ones written, readable against the track in
       * light and dark.
       */
      tone: Exclude<MeterTone, "color">;
      color?: never;
    }
);
