// Shared number/currency formatters used across every app. They live in $kit so app + admin consume
// one implementation instead of duplicating it. Browser-safe: kit can't depend on $app/env,
// so the locale falls back to en-US on the server (compact/standard number notation is locale-fixed
// to "en" regardless, so only currency formatting varies by locale).
const locale = typeof navigator !== "undefined" ? navigator.language : "en-US";

/**
 * Compact number notation, e.g. `1K`, `363K`, `2M`, `1B`. Use for large counts in tables/cards.
 *
 * @param {number | bigint} value
 * @returns {string}
 */
export function formatNumberShort(value) {
  return new Intl.NumberFormat("en", { notation: "compact", compactDisplay: "short" }).format(
    value
  );
}

/**
 * Full number with grouping, e.g. `363,224`. Accepts bigints and numeric strings; null/undefined →
 * 0.
 *
 * @param {bigint | string | number | undefined | null} value
 * @returns {string | number}
 */
export function formatNumberLong(value) {
  if (value === undefined || value === null) return 0;
  if (typeof value === "string") value = BigInt(value);

  return new Intl.NumberFormat("en", { notation: "standard", compactDisplay: "short" }).format(
    value
  );
}

/**
 * Currency amount from cents, e.g. `$12` / `$12.34`. Locale-aware for grouping/symbol placement.
 *
 * @param {number} amount Amount in cents
 * @param {Object} [options]
 * @param {string} [options.currency="usd"] Default is `"usd"`
 * @param {boolean} [options.includeDecimalsOn00=true] Default is `true`
 * @returns {string}
 */
export function formatCurrency(amount, options = { currency: "usd", includeDecimalsOn00: true }) {
  const decimal = amount / 100;
  const isInt = decimal % 1 === 0;

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: options?.currency || "USD",
    minimumFractionDigits: options.includeDecimalsOn00 === false && isInt ? 0 : 2
  }).format(decimal);
}
