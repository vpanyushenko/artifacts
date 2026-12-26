/**
 * The palette real series draw from, in the order of the API's series palette
 * (`SERIES_COLOR_CONFIGS.palette`), so a chart colored here and one colored by the API agree. Gray
 * is out of the rotation because the folded `Other` row owns it, and a real series landing on gray
 * reads as `Other`. The last four came later and were added at the end, so series one to seven keep
 * their colors.
 *
 * @type {import("#lib/utils/types.d.ts").Color[]}
 */
export const SERIES_COLORS = [
  "blue",
  "teal",
  "purple",
  "pink",
  "green",
  "amber",
  "red",
  "lime",
  "indigo",
  "fuchsia",
  "orange"
];

/**
 * Colour for the Nth real series, cycling once the palette runs out.
 *
 * @param {number} index
 * @returns {import("#lib/utils/types.d.ts").Color}
 */
export function seriesColor(index) {
  return SERIES_COLORS[index % SERIES_COLORS.length];
}
