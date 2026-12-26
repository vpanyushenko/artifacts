export const WIDTHS = {
  "w-18": "w-18",
  "w-24": "w-24",
  "w-36": "w-36",
  "w-48": "w-48",
  "w-60": "w-60",
  "w-72": "w-72",
  "w-96": "w-96",
  "w-128": "w-128"
};

/**
 * Rem width for each sidebar size token — the single source of truth for the layout frame. The
 * sidebar element and its matching content offset both compute `calc(<rem> /
 * var(--ui-scale-effective, 1))` from this one map, so the two can never drift (a width/offset
 * mismatch would make content underlap or gap from the sidebar) and the frame holds its true width
 * while content scales.
 *
 * @type {Record<string, string>}
 */
export const SIDEBAR_WIDTH_REM = {
  "w-18": "4.5rem",
  "w-24": "6rem",
  "w-36": "9rem",
  "w-48": "12rem",
  "w-60": "15rem",
  "w-72": "18rem",
  "w-96": "24rem",
  "w-128": "32rem"
};
