/** Value-rule classification shared by the Uptime strip and callers folding several series. */

/**
 * Read-side view of {@link import("./chart.d.ts").UptimeRuleMatch}; every union member is assignable
 * to it.
 *
 * @typedef {{
 *   equals?: string | number | boolean;
 *   not_equals?: string | number | boolean;
 *   gt?: number;
 *   gte?: number;
 *   lt?: number;
 *   lte?: number;
 *   between?: [number, number];
 *   in?: (string | number)[];
 *   not_in?: (string | number)[];
 * }} UptimeRuleMatchFields
 */

/**
 * First matching rule wins, evaluated in the order the rules were authored. The validation layer
 * guarantees one operator per match object.
 *
 * @param {number} value
 * @param {UptimeRuleMatchFields} match
 * @returns {boolean}
 */
export function matchesUptimeRule(value, match) {
  if (match.equals !== undefined) return value === match.equals;
  if (match.not_equals !== undefined) return value !== match.not_equals;
  if (match.gt !== undefined) return value > match.gt;
  if (match.gte !== undefined) return value >= match.gte;
  if (match.lt !== undefined) return value < match.lt;
  if (match.lte !== undefined) return value <= match.lte;
  if (match.between !== undefined) return value >= match.between[0] && value <= match.between[1];
  if (match.in !== undefined) return match.in.includes(value);
  if (match.not_in !== undefined) return !match.not_in.includes(value);

  return false;
}

/**
 * Index of the first rule the value matches; rules.length when nothing matches. Lower index =
 * higher priority = worse state, so "the worst of these values" is the one with the LOWEST result —
 * never the numeric minimum, which inverts for high-is-bad rule sets like error rates.
 *
 * @param {number} value
 * @param {{ match: UptimeRuleMatchFields }[]} rules
 * @returns {number}
 */
export function classifyUptimePriority(value, rules) {
  for (let i = 0; i < rules.length; i++) {
    if (matchesUptimeRule(value, rules[i].match)) return i;
  }

  return rules.length;
}
