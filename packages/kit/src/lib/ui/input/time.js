// A time of day as the time field holds it: minutes since midnight, written "HH:mm" in 24 hours.

const MINUTES_IN_DAY = 24 * 60;

/**
 * Whether the system, or the given locale, writes times in 12 or 24 hours.
 *
 * @param {string} [locale]
 * @returns {12 | 24}
 */
export function readHourCycle(locale) {
  const { hour12 } = new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions();

  return hour12 ? 12 : 24;
}

/**
 * The locale's names for the two halves of the day, as AM and PM in English.
 *
 * @param {string} [locale]
 */
export function readDayPeriodLabels(locale) {
  const format = new Intl.DateTimeFormat(locale, { hour: "numeric", hour12: true });

  /** @param {number} hour */
  const readLabel = (hour) =>
    format.formatToParts(new Date(2000, 0, 1, hour)).find((part) => part.type === "dayPeriod")
      ?.value ?? (hour < 12 ? "AM" : "PM");

  return { am: readLabel(9), pm: readLabel(21) };
}

/**
 * "HH:mm" as minutes since midnight, or null for anything else.
 *
 * @param {string | null | undefined} value
 */
export function readTimeMinutes(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value ?? "");

  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);

  if (hour > 23 || minute > 59) return null;

  return hour * 60 + minute;
}

/**
 * Minutes since midnight written "HH:mm".
 *
 * @param {number} minutes
 */
export function writeTimeValue(minutes) {
  const wrapped = ((minutes % MINUTES_IN_DAY) + MINUTES_IN_DAY) % MINUTES_IN_DAY;
  const hour = Math.floor(wrapped / 60);

  return `${String(hour).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

/**
 * A time pulled inside min and max ("HH:mm" each, either left out).
 *
 * @param {number} minutes
 * @param {{ min?: string; max?: string }} range
 */
export function clampTimeMinutes(minutes, { min, max }) {
  const lowest = readTimeMinutes(min);
  const highest = readTimeMinutes(max);

  if (lowest !== null && minutes < lowest) return lowest;
  if (highest !== null && minutes > highest) return highest;

  return minutes;
}

/**
 * A time typed or pasted as text, in minutes since midnight: 10:15, 1015, 10.15, 9:05 pm, 21:05, or
 * 10 pm. Null when it is no time.
 *
 * @param {string} text
 */
export function parseTypedTime(text) {
  const match = /^\s*(\d{1,2})(?:[:.\s]?(\d{2}))?\s*(a|p|am|pm|a\.m\.|p\.m\.)?\s*$/i.exec(text);

  if (!match) return null;

  let hour = Number(match[1]);
  const minute = Number(match[2] ?? "0");
  let period = null;

  if (match[3]) period = match[3].toLowerCase().startsWith("p") ? "pm" : "am";

  if (minute > 59) return null;

  if (period) {
    if (hour < 1 || hour > 12) return null;

    hour = (hour % 12) + (period === "pm" ? 12 : 0);
  } else if (hour > 23) {
    return null;
  }

  return hour * 60 + minute;
}
