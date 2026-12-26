import { DateTime } from "luxon";

/**
 * A day's first instant in `timezone`: its midnight, or the first time its clock shows where a
 * change skips midnight, as America/Santiago's spring change starts its day at 01:00. Null when
 * `date` is no real day.
 *
 * @param {string} date A day as YYYY-MM-DD.
 * @param {string} timezone
 */
export function readDayStart(date, timezone) {
  const start = DateTime.fromISO(date, { zone: timezone }).startOf("day");

  return start.isValid && start.toISODate() === date ? start : null;
}

/**
 * The day after `date`, as YYYY-MM-DD: the calendar's next day, whatever any clock does on it.
 *
 * @param {string} date A day as YYYY-MM-DD.
 */
export function readNextDay(date) {
  return DateTime.fromISO(date, { zone: "utc" }).plus({ days: 1 }).toISODate() ?? "";
}
