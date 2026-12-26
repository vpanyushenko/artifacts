/** @type {Record<import("./chart.js").Color, string>} */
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
  gray: "stroke-gray-500"
};

/** @type {Record<import("./chart.js").Color, string>} */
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
  gray: "fill-gray-500"
};

/** @type {Record<import("./chart.js").Color, string>} */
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

/** @type {import("./chart.js").Color[]} */
export const COLORS = [
  "blue",
  "red",
  "amber",
  "green",
  "teal",
  "purple",
  "pink",
  "lime",
  "indigo",
  "fuchsia",
  "orange"
];

/**
 * @param {string | any} key
 * @param {number} index
 * @returns {import("./chart.js").Color}
 */
export function getColor(key, index = 0) {
  //if the index is greater than the length of the COLORS array, start from the beginning and loop
  return COLORS.find((C) => C === key) ?? COLORS[index % COLORS.length];
}
