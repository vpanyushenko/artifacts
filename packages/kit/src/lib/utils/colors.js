/** @type {Record<import("./types.d.ts").Color, string>} */
export const BUTTON_COLORS = {
  gray: "bg-gray-1000 text-background-100 ring-gray-1000 hover:bg-[color-mix(in_srgb,theme(colors.gray.1000)_85%,transparent)]",
  blue: "bg-blue-700 text-white ring-blue-800 hover:bg-[color-mix(in_srgb,theme(colors.blue.700)_85%,transparent)]",
  red: "bg-red-700 text-white ring-red-800 hover:bg-[color-mix(in_srgb,theme(colors.red.700)_85%,transparent)]",
  amber:
    "bg-amber-700 text-black ring-amber-800 hover:bg-[color-mix(in_srgb,theme(colors.amber.700)_85%,transparent)]",
  green:
    "bg-green-700 text-white ring-green-800 hover:bg-[color-mix(in_srgb,theme(colors.green.700)_85%,transparent)]",
  teal: "bg-teal-700 text-white ring-teal-800 hover:bg-[color-mix(in_srgb,theme(colors.teal.700)_85%,transparent)]",
  purple:
    "bg-purple-700 text-white ring-purple-800 hover:bg-[color-mix(in_srgb,theme(colors.purple.700)_85%,transparent)]",
  pink: "bg-pink-700 text-white ring-pink-800 hover:bg-[color-mix(in_srgb,theme(colors.pink.700)_85%,transparent)]",
  lime: "bg-lime-700 text-black ring-lime-800 hover:bg-[color-mix(in_srgb,theme(colors.lime.700)_85%,transparent)]",
  indigo:
    "bg-indigo-700 text-white ring-indigo-800 hover:bg-[color-mix(in_srgb,theme(colors.indigo.700)_85%,transparent)]",
  fuchsia:
    "bg-fuchsia-700 text-white ring-fuchsia-800 hover:bg-[color-mix(in_srgb,theme(colors.fuchsia.700)_85%,transparent)]",
  orange:
    "bg-orange-700 text-white ring-orange-800 hover:bg-[color-mix(in_srgb,theme(colors.orange.700)_85%,transparent)]"
};

export const BUTTON_THEMES = {
  solid: BUTTON_COLORS.gray,
  error:
    "bg-error text-white ring-red-800 hover:bg-[color-mix(in_srgb,theme(colors.error)_85%,transparent)]",
  // A quiet fill with no ring, so it never reads as a text field's surface beside one.
  soft: "bg-gray-100 text-gray-1000 ring-transparent hover:bg-gray-200",
  outline: "bg-transparent ring-gray-300 text-gray-1000 hover:bg-hover",
  ghost: "bg-transparent text-gray-1000 hover:bg-hover ring-transparent"
};

/** @type {Record<import("./types.d.ts").ChipColor, import("./types.d.ts").ChipColor>} */
export const CHIP_COLOR_KEYS = {
  primary: "primary",
  gray: "gray",
  green: "green",
  red: "red",
  amber: "amber",
  blue: "blue",
  teal: "teal",
  purple: "purple",
  pink: "pink",
  lime: "lime",
  indigo: "indigo",
  fuchsia: "fuchsia",
  orange: "orange"
};

/**
 * A rich text reference's chip by its trigger's color: the light tint under the color's dark text,
 * and gray the field's own tint.
 *
 * @type {Record<import("./types.d.ts").Color, string>}
 */
export const RICH_TEXT_CHIP_COLORS = {
  gray: "bg-gray-alpha-200 text-gray-1000",
  green: "bg-green-200 text-green-900",
  red: "bg-red-200 text-red-900",
  amber: "bg-amber-200 text-amber-900",
  blue: "bg-blue-200 text-blue-900",
  teal: "bg-teal-200 text-teal-900",
  purple: "bg-purple-200 text-purple-900",
  pink: "bg-pink-200 text-pink-900",
  lime: "bg-lime-200 text-lime-900",
  indigo: "bg-indigo-200 text-indigo-900",
  fuchsia: "bg-fuchsia-200 text-fuchsia-900",
  orange: "bg-orange-200 text-orange-900"
};

/**
 * `primary` tints the theme accent faintly under full-contrast text, so a chip stands apart from
 * the gray field it sits in without reading as a status.
 *
 * @type {Record<import("./types.d.ts").ChipColor, string>}
 */
export const CHIP_COLORS = {
  primary: "bg-primary/[0.14] text-gray-1000 ring-primary/[0.35]",
  gray: "bg-gray-100 text-gray-900 ring-gray-400",
  green: "bg-green-100 text-green-900 ring-green-400",
  red: "bg-red-100 text-red-900 ring-red-400",
  amber: "bg-amber-100 text-amber-900 ring-amber-400",
  blue: "bg-blue-100 text-blue-900 ring-blue-400",
  teal: "bg-teal-100 text-teal-900 ring-teal-400",
  purple: "bg-purple-100 text-purple-900 ring-purple-400",
  pink: "bg-pink-100 text-pink-900 ring-pink-400",
  lime: "bg-lime-100 text-lime-900 ring-lime-400",
  indigo: "bg-indigo-100 text-indigo-900 ring-indigo-400",
  fuchsia: "bg-fuchsia-100 text-fuchsia-900 ring-fuchsia-400",
  orange: "bg-orange-100 text-orange-900 ring-orange-400"
};

/**
 * A badge's count by theme and color. Solid red is Button's badge (the theme's error red); soft is
 * a chip's tint; outline and ghost draw only a ring or the text.
 *
 * @type {Record<
 *   import("./types.d.ts").BadgeTheme,
 *   Record<import("./types.d.ts").BadgeColor, string>
 * >}
 */
export const BADGE_COLORS = {
  solid: {
    gray: "bg-gray-1000 text-background-100",
    red: "bg-error text-white",
    primary: "bg-primary text-white",
    blue: "bg-blue-700 text-white",
    green: "bg-green-700 text-white",
    amber: "bg-amber-700 text-black",
    teal: "bg-teal-700 text-white",
    purple: "bg-purple-700 text-white",
    pink: "bg-pink-700 text-white",
    orange: "bg-orange-700 text-white",
    lime: "bg-lime-700 text-black",
    indigo: "bg-indigo-700 text-white",
    fuchsia: "bg-fuchsia-700 text-white"
  },
  soft: {
    gray: "bg-gray-100 text-gray-900 ring-1 ring-inset ring-gray-400",
    red: "bg-red-100 text-red-900 ring-1 ring-inset ring-red-400",
    primary: "bg-primary/[0.14] text-gray-1000 ring-1 ring-inset ring-primary/[0.35]",
    blue: "bg-blue-100 text-blue-900 ring-1 ring-inset ring-blue-400",
    green: "bg-green-100 text-green-900 ring-1 ring-inset ring-green-400",
    amber: "bg-amber-100 text-amber-900 ring-1 ring-inset ring-amber-400",
    teal: "bg-teal-100 text-teal-900 ring-1 ring-inset ring-teal-400",
    purple: "bg-purple-100 text-purple-900 ring-1 ring-inset ring-purple-400",
    pink: "bg-pink-100 text-pink-900 ring-1 ring-inset ring-pink-400",
    orange: "bg-orange-100 text-orange-900 ring-1 ring-inset ring-orange-400",
    lime: "bg-lime-100 text-lime-900 ring-1 ring-inset ring-lime-400",
    indigo: "bg-indigo-100 text-indigo-900 ring-1 ring-inset ring-indigo-400",
    fuchsia: "bg-fuchsia-100 text-fuchsia-900 ring-1 ring-inset ring-fuchsia-400"
  },
  outline: {
    gray: "text-gray-900 ring-1 ring-inset ring-gray-400",
    red: "text-red-900 ring-1 ring-inset ring-red-400",
    primary: "text-primary ring-1 ring-inset ring-primary",
    blue: "text-blue-900 ring-1 ring-inset ring-blue-400",
    green: "text-green-900 ring-1 ring-inset ring-green-400",
    amber: "text-amber-900 ring-1 ring-inset ring-amber-400",
    teal: "text-teal-900 ring-1 ring-inset ring-teal-400",
    purple: "text-purple-900 ring-1 ring-inset ring-purple-400",
    pink: "text-pink-900 ring-1 ring-inset ring-pink-400",
    orange: "text-orange-900 ring-1 ring-inset ring-orange-400",
    lime: "text-lime-900 ring-1 ring-inset ring-lime-400",
    indigo: "text-indigo-900 ring-1 ring-inset ring-indigo-400",
    fuchsia: "text-fuchsia-900 ring-1 ring-inset ring-fuchsia-400"
  },
  ghost: {
    gray: "text-gray-900",
    red: "text-red-900",
    primary: "text-primary",
    blue: "text-blue-900",
    green: "text-green-900",
    amber: "text-amber-900",
    teal: "text-teal-900",
    purple: "text-purple-900",
    pink: "text-pink-900",
    orange: "text-orange-900",
    lime: "text-lime-900",
    indigo: "text-indigo-900",
    fuchsia: "text-fuchsia-900"
  }
};

/**
 * A badge's dot, which has no text to color, by theme and color.
 *
 * @type {Record<
 *   import("./types.d.ts").BadgeTheme,
 *   Record<import("./types.d.ts").BadgeColor, string>
 * >}
 */
export const BADGE_DOT_COLORS = {
  solid: {
    gray: "bg-gray-1000",
    red: "bg-error",
    primary: "bg-primary",
    blue: "bg-blue-700",
    green: "bg-green-700",
    amber: "bg-amber-700",
    teal: "bg-teal-700",
    purple: "bg-purple-700",
    pink: "bg-pink-700",
    orange: "bg-orange-700",
    lime: "bg-lime-700",
    indigo: "bg-indigo-700",
    fuchsia: "bg-fuchsia-700"
  },
  soft: {
    gray: "bg-gray-400",
    red: "bg-red-400",
    primary: "bg-primary/50",
    blue: "bg-blue-400",
    green: "bg-green-400",
    amber: "bg-amber-400",
    teal: "bg-teal-400",
    purple: "bg-purple-400",
    pink: "bg-pink-400",
    orange: "bg-orange-400",
    lime: "bg-lime-400",
    indigo: "bg-indigo-400",
    fuchsia: "bg-fuchsia-400"
  },
  outline: {
    gray: "ring-1 ring-inset ring-gray-500",
    red: "ring-1 ring-inset ring-red-500",
    primary: "ring-1 ring-inset ring-primary",
    blue: "ring-1 ring-inset ring-blue-500",
    green: "ring-1 ring-inset ring-green-500",
    amber: "ring-1 ring-inset ring-amber-500",
    teal: "ring-1 ring-inset ring-teal-500",
    purple: "ring-1 ring-inset ring-purple-500",
    pink: "ring-1 ring-inset ring-pink-500",
    orange: "ring-1 ring-inset ring-orange-500",
    lime: "ring-1 ring-inset ring-lime-500",
    indigo: "ring-1 ring-inset ring-indigo-500",
    fuchsia: "ring-1 ring-inset ring-fuchsia-500"
  },
  ghost: {
    gray: "bg-gray-700",
    red: "bg-red-700",
    primary: "bg-primary",
    blue: "bg-blue-700",
    green: "bg-green-700",
    amber: "bg-amber-700",
    teal: "bg-teal-700",
    purple: "bg-purple-700",
    pink: "bg-pink-700",
    orange: "bg-orange-700",
    lime: "bg-lime-700",
    indigo: "bg-indigo-700",
    fuchsia: "bg-fuchsia-700"
  }
};

/**
 * A chip drawn as an outline: the surface's white with a thin ring of its color, the plain look for
 * a label beside tinted ones.
 *
 * @type {Record<import("./types.d.ts").ChipColor, string>}
 */
export const CHIP_OUTLINE_COLORS = {
  primary: "bg-background-100 text-gray-1000 ring-primary/[0.5]",
  gray: "bg-background-100 text-gray-1000 ring-gray-alpha-400",
  green: "bg-background-100 text-green-900 ring-green-400",
  red: "bg-background-100 text-red-900 ring-red-400",
  amber: "bg-background-100 text-amber-900 ring-amber-400",
  blue: "bg-background-100 text-blue-900 ring-blue-400",
  teal: "bg-background-100 text-teal-900 ring-teal-400",
  purple: "bg-background-100 text-purple-900 ring-purple-400",
  pink: "bg-background-100 text-pink-900 ring-pink-400",
  lime: "bg-background-100 text-lime-900 ring-lime-400",
  indigo: "bg-background-100 text-indigo-900 ring-indigo-400",
  fuchsia: "bg-background-100 text-fuchsia-900 ring-fuchsia-400",
  orange: "bg-background-100 text-orange-900 ring-orange-400"
};

/** @type {Record<import("./types.d.ts").BannerColor, import("./types.d.ts").BannerColor>} */
export const BANNER_COLOR_KEYS = {
  gray: "gray",
  green: "green",
  red: "red",
  amber: "amber",
  blue: "blue",
  purple: "purple"
};

/** @type {Record<import("./types.d.ts").BannerColor, string>} */
export const BANNER_COLORS = {
  gray: "bg-gray-100 text-gray-900 ring-gray-400",
  green: "bg-green-100 text-green-900 ring-green-400",
  red: "bg-red-100 text-red-900 ring-red-400",
  amber: "bg-amber-100 text-amber-900 ring-amber-400",
  blue: "bg-blue-100 text-blue-900 ring-blue-400",
  purple: "bg-purple-100 text-purple-900 ring-purple-400"
};

/**
 * A banner's close button. Its edge is the lightest that reaches 3:1 against every banner in every
 * theme (amber in the light ones is the closest, at 3.2); its icon, below, reaches 4.5:1.
 *
 * @type {Record<import("./types.d.ts").BannerColor, string>}
 */
export const BANNER_BUTTON_COLORS = {
  gray: "bg-gray-100 text-gray-900 ring-gray-900/80 hover:bg-gray-500",
  green: "bg-green-100 text-green-900 ring-green-900/80 hover:bg-green-500",
  red: "bg-red-100 text-red-900 ring-red-900/80 hover:bg-red-500",
  amber: "bg-amber-100 text-amber-900 ring-amber-900/80 hover:bg-amber-500",
  blue: "bg-blue-100 text-blue-900 ring-blue-900/80 hover:bg-blue-500",
  purple: "bg-purple-100 text-purple-900 ring-purple-900/80 hover:bg-purple-500"
};

/** @type {Record<import("./types.d.ts").BannerColor, string>} */
export const BANNER_ICON_COLORS = {
  gray: "stroke-gray-900",
  green: "stroke-green-900",
  red: "stroke-red-900",
  amber: "stroke-amber-900",
  blue: "stroke-blue-900",
  purple: "stroke-purple-900"
};

/** @type {Record<import("./types.d.ts").SeriesColor, string>} */
export const STROKE_COLORS = {
  blue: "stroke-blue-500",
  red: "stroke-red-500",
  amber: "stroke-amber-500",
  green: "stroke-green-500",
  teal: "stroke-teal-500",
  purple: "stroke-purple-500",
  pink: "stroke-pink-500",
  lime: "stroke-lime-500",
  indigo: "stroke-indigo-500",
  fuchsia: "stroke-fuchsia-500",
  orange: "stroke-orange-500",
  gray: "stroke-gray-400",
  ink: "stroke-gray-1000",
  primary: "stroke-primary"
};

/** @type {Record<import("./types.d.ts").SeriesColor, string>} */
export const TREND_COLORS = {
  blue: "stroke-blue-800",
  red: "stroke-red-800",
  amber: "stroke-amber-800",
  green: "stroke-green-800",
  teal: "stroke-teal-800",
  purple: "stroke-purple-800",
  pink: "stroke-pink-800",
  lime: "stroke-lime-800",
  indigo: "stroke-indigo-800",
  fuchsia: "stroke-fuchsia-800",
  orange: "stroke-orange-800",
  gray: "stroke-gray-600",
  ink: "stroke-gray-800",
  primary: "stroke-primary"
};

/** @type {Record<import("./types.d.ts").SeriesColor, string>} */
export const FILL_COLORS = {
  blue: "fill-blue-500",
  red: "fill-red-500",
  amber: "fill-amber-500",
  green: "fill-green-500",
  teal: "fill-teal-500",
  purple: "fill-purple-500",
  pink: "fill-pink-500",
  lime: "fill-lime-500",
  indigo: "fill-indigo-500",
  fuchsia: "fill-fuchsia-500",
  orange: "fill-orange-500",
  gray: "fill-gray-300",
  ink: "fill-gray-1000",
  primary: "fill-primary"
};

/** @type {Record<import("./types.d.ts").SeriesColor, string>} */
export const BG_COLORS = {
  blue: "bg-blue-700",
  red: "bg-red-700",
  amber: "bg-amber-700",
  green: "bg-green-700",
  teal: "bg-teal-700",
  purple: "bg-purple-700",
  pink: "bg-pink-700",
  lime: "bg-lime-700",
  indigo: "bg-indigo-700",
  fuchsia: "bg-fuchsia-700",
  orange: "bg-orange-700",
  gray: "bg-gray-700",
  ink: "bg-gray-1000",
  primary: "bg-primary"
};

/**
 * The outlined counterpart to `BG_COLORS`, on the SAME shade so a hollow swatch and a filled one
 * read as one series in two states rather than as two series.
 *
 * @type {Record<import("./types.d.ts").SeriesColor, string>}
 */
export const BORDER_COLORS = {
  blue: "border-blue-700",
  red: "border-red-700",
  amber: "border-amber-700",
  green: "border-green-700",
  teal: "border-teal-700",
  purple: "border-purple-700",
  pink: "border-pink-700",
  lime: "border-lime-700",
  indigo: "border-indigo-700",
  fuchsia: "border-fuchsia-700",
  orange: "border-orange-700",
  gray: "border-gray-700",
  ink: "border-gray-1000",
  primary: "border-primary"
};

/** @type {Record<import("./types.d.ts").Color, string>} */
export const FILL_COLORS_LIGHT = {
  blue: "fill-blue-200",
  red: "fill-red-200",
  amber: "fill-amber-200",
  green: "fill-green-200",
  teal: "fill-teal-200",
  purple: "fill-purple-200",
  pink: "fill-pink-200",
  lime: "fill-lime-200",
  indigo: "fill-indigo-200",
  fuchsia: "fill-fuchsia-200",
  orange: "fill-orange-200",
  gray: "fill-gray-200"
};

/**
 * Foreground fill tone for `Meter`. `gray` deliberately uses `gray-1000` (matches Button's solid
 * variant) so the default meter reads as a neutral foreground over the alpha track. The colored
 * variants land at -500 (mid-saturation) so they read at the same visual weight as the gray default
 * rather than washing out next to it.
 *
 * @type {Record<import("./types.d.ts").Color, string>}
 */
export const METER_COLORS = {
  blue: "bg-blue-500",
  red: "bg-red-500",
  amber: "bg-amber-500",
  green: "bg-green-500",
  teal: "bg-teal-500",
  purple: "bg-purple-500",
  pink: "bg-pink-500",
  lime: "bg-lime-500",
  indigo: "bg-indigo-500",
  fuchsia: "bg-fuchsia-500",
  orange: "bg-orange-500",
  gray: "bg-gray-1000"
};

/**
 * Fill tone for one segment of a STACKED meter, which is a different job from `METER_COLORS` and
 * disagrees with it about gray. A lone meter's gray IS its emphasis fill, so it lands at
 * `gray-1000`; a gray segment beside blue and red means "the neutral one", so it takes the same
 * `300` that `FILL_COLORS` gives chart marks. Reusing the meter shade rendered a neutral slice
 * near-black.
 *
 * @type {Record<import("./types.d.ts").Color, string>}
 */
export const METER_SEGMENT_COLORS = {
  blue: "bg-blue-500",
  red: "bg-red-500",
  amber: "bg-amber-500",
  green: "bg-green-500",
  teal: "bg-teal-500",
  purple: "bg-purple-500",
  pink: "bg-pink-500",
  lime: "bg-lime-500",
  indigo: "bg-indigo-500",
  fuchsia: "bg-fuchsia-500",
  orange: "bg-orange-500",
  gray: "bg-gray-300"
};

/** @type {import("./types.d.ts").Color[]} */
// The four added colors come after gray, so anything that cycles this list by index keeps the colors
// it drew before them.
export const COLORS = [
  "blue",
  "red",
  "amber",
  "green",
  "teal",
  "purple",
  "pink",
  "gray",
  "lime",
  "indigo",
  "fuchsia",
  "orange"
];

/**
 * @param {string | any} key
 * @param {number} index
 * @returns {import("./types.d.ts").Color}
 */
export function getColor(key, index = 0) {
  //if the index is greater than the length of the COLORS array, start from the beginning and loop
  return COLORS.find((C) => C === key) ?? COLORS[index % COLORS.length];
}

/**
 * A series color a caller pins: a palette color, or `ink` and `primary`, which only a pin reaches
 * because the rotation never hands them out.
 *
 * @param {string | any} key
 * @param {number} index
 * @returns {import("./types.d.ts").SeriesColor}
 */
export function getSeriesColor(key, index = 0) {
  if (key === "ink" || key === "primary") return key;

  return getColor(key, index);
}

/**
 * A series color as a CSS color, for gradient stops, which a `stroke-*` or `fill-*` class cannot
 * reach.
 *
 * @param {import("./types.d.ts").SeriesColor} color
 */
export function readSeriesColorValue(color) {
  if (color === "primary") return "hsla(var(--primary-hsla) / 1)";
  if (color === "ink") return "hsla(var(--gray-1000-hsla) / 1)";

  return `hsla(var(--${color}-500-hsla) / 1)`;
}
