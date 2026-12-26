import { extendTailwindMerge } from "tailwind-merge";

// `ring-focus` and `outline-focus` are widths (tailwind.css's theme). Unregistered, tailwind-merge
// reads them as colors and drops the focus color beside them.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "ring-w": [{ ring: ["focus"] }],
      "outline-w": [{ outline: ["focus"] }]
    }
  }
});

/**
 * @param {string} string
 * @returns
 */
export function hasResetClass(string) {
  if (!string) return false;

  const pattern = /\breset\b/;

  return pattern.test(string);
}

/**
 * @param {string} string
 * @returns
 */
export function onlyDataTgClasses(string) {
  if (!string) return "";

  const classes = string.split(/\s+/);
  const filtered = classes.filter((c) => c.startsWith("data-tg-"));

  return filtered.join(" ");
}

/**
 * @param {string} default_classes
 * @param {string} classes
 * @param {string[]} args
 * @returns
 */
export function merge(default_classes, classes, ...args) {
  const processedClasses = hasResetClass(classes)
    ? onlyDataTgClasses(classes)
    : `${default_classes || ""} ${classes || ""}`.trim();

  return twMerge(processedClasses, ...args);
}
