/**
 * What a screen reader says for a badge's count after the name of the row that shows it: "1 item",
 * "128 items" (the whole number, though the badge shows 99+), and nothing for 0 or a dot. The row
 * reads "Alerts, 128 items" instead of a bare number.
 *
 * @param {number | boolean | undefined} count
 */
export function readBadgeCount(count) {
  if (typeof count !== "number" || !(count > 0)) return "";

  return count === 1 ? "1 item" : `${count} items`;
}
