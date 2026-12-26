/**
 * @typedef {Object} FormattedUnit
 * @property {string} value - The numeric value as a string
 * @property {string | null} prefixedUnit - The unit if it appears before the value
 * @property {string | null} suffixedUnit - The unit if it appears after the value
 * @property {boolean} converted - Whether the value was converted from its original unit
 * @property {string} formatted - The formatted string with units
 */

/**
 * One unit a family prints in. A value prints in the first conversion whose threshold it is below,
 * divided by the conversion's factor.
 *
 * @typedef {Object} UnitConversion
 * @property {number} threshold - The upper bound, in the family's base unit
 * @property {number} factor - How many base units make one of this unit; 1 for the base unit
 * @property {string} unit - The unit as printed
 * @property {string} [separator=" "] - Between the value and a suffixed unit. Default is `" "`
 */

/**
 * @typedef {Object} UnitConfig
 * @property {string[]} aliases - Array of alternative names for the unit
 * @property {UnitConversion[]} conversions - Ordered by threshold, base unit first
 * @property {"prefix" | "suffix"} position - Position of the unit relative to the value
 * @property {number} [exactFractionDigits] - Fraction digits a value keeps when the caller shows
 *   one exact value rather than a compact axis tick
 */

/** @typedef {Object<string, UnitConfig>} UnitConfigMap */

/**
 * The unit and decimals every value of a column prints in, as `addUnits` options.
 *
 * @typedef {{ unit: string; round: number }} ColumnUnit
 */

/**
 * Unit conversion configuration. Each category contains aliases and conversion rules. Currency
 * units render whole cents whenever the caller is showing an exact value, so a tooltip reads
 * `$472.40` rather than the `$472.4` that plain `toLocaleString` produces; axis ticks leave `exact`
 * unset and stay compact.
 *
 * @type {UnitConfigMap}
 */
const UNIT_CONFIG = {
  ms: {
    aliases: ["ms", "milliseconds", "millisecond", "millis"],
    position: "suffix",
    conversions: [
      { threshold: 1000, factor: 1, unit: "ms" },
      { threshold: 60000, factor: 1000, unit: "s" },
      { threshold: 3600000, factor: 60000, unit: "m" },
      { threshold: Infinity, factor: 3600000, unit: "h" }
    ]
  },
  s: {
    aliases: ["s", "sec", "secs", "second", "seconds"],
    position: "suffix",
    conversions: [
      { threshold: 60, factor: 1, unit: "s" },
      { threshold: 3600, factor: 60, unit: "m" },
      { threshold: Infinity, factor: 3600, unit: "h" }
    ]
  },
  min: {
    aliases: ["m", "min", "mins", "minute", "minutes"],
    position: "suffix",
    conversions: [
      { threshold: 60, factor: 1, unit: "m" },
      { threshold: Infinity, factor: 60, unit: "h" }
    ]
  },
  h: {
    aliases: ["h", "hr", "hrs", "hour", "hours"],
    position: "suffix",
    conversions: [{ threshold: Infinity, factor: 1, unit: "h" }]
  },
  g: {
    aliases: ["g", "gram", "grams"],
    position: "suffix",
    conversions: [
      { threshold: 1000, factor: 1, unit: "g" },
      { threshold: Infinity, factor: 1000, unit: "kg" }
    ]
  },
  kg: {
    aliases: ["kg", "kilo", "kilos", "kilogram", "kilograms"],
    position: "suffix",
    conversions: [{ threshold: Infinity, factor: 1, unit: "kg" }]
  },
  lb: {
    aliases: ["lb", "lbs", "pound", "pounds"],
    position: "suffix",
    conversions: [
      { threshold: 2000, factor: 1, unit: "lb" },
      { threshold: Infinity, factor: 2000, unit: "t" }
    ]
  },
  mm: {
    aliases: ["mm", "millimeter", "millimeters"],
    position: "suffix",
    conversions: [
      { threshold: 10, factor: 1, unit: "mm" },
      { threshold: 1000, factor: 10, unit: "cm" },
      { threshold: Infinity, factor: 1000, unit: "m" }
    ]
  },
  cm: {
    aliases: ["cm", "centimeter", "centimeters"],
    position: "suffix",
    conversions: [
      { threshold: 100, factor: 1, unit: "cm" },
      { threshold: Infinity, factor: 100, unit: "m" }
    ]
  },
  meter: {
    aliases: ["m", "meter", "meters", "metre", "metres"],
    position: "suffix",
    conversions: [
      { threshold: 1000, factor: 1, unit: "m" },
      { threshold: Infinity, factor: 1000, unit: "km" }
    ]
  },
  km: {
    aliases: ["km", "kilometer", "kilometers", "kilometre", "kilometres"],
    position: "suffix",
    conversions: [{ threshold: Infinity, factor: 1, unit: "km" }]
  },
  USD: {
    aliases: ["$", "USD", "dollar", "dollars"],
    position: "prefix",
    exactFractionDigits: 2,
    conversions: [{ threshold: Infinity, factor: 1, unit: "$" }]
  },
  EUR: {
    aliases: ["€", "EUR", "euro", "euros"],
    position: "prefix",
    exactFractionDigits: 2,
    conversions: [{ threshold: Infinity, factor: 1, unit: "€" }]
  },
  GBP: {
    aliases: ["£", "GBP", "pound sterling", "pounds sterling"],
    position: "prefix",
    exactFractionDigits: 2,
    conversions: [{ threshold: Infinity, factor: 1, unit: "£" }]
  },
  bytes: {
    aliases: ["B", "byte", "bytes"],
    position: "suffix",
    conversions: [
      { threshold: 1024, factor: 1, unit: "B" },
      { threshold: 1048576, factor: 1024, unit: "KB" },
      { threshold: 1073741824, factor: 1048576, unit: "MB" },
      { threshold: 1099511627776, factor: 1073741824, unit: "GB" },
      { threshold: Infinity, factor: 1099511627776, unit: "TB" }
    ]
  },
  percent: {
    aliases: ["%", "percent", "percentage"],
    position: "suffix",
    conversions: [{ threshold: Infinity, factor: 1, unit: "%", separator: "" }]
  },
  celsius: {
    aliases: ["°C", "C", "celsius", "Celsius"],
    position: "suffix",
    conversions: [{ threshold: Infinity, factor: 1, unit: "°C", separator: "" }]
  },
  fahrenheit: {
    aliases: ["°F", "F", "fahrenheit", "Fahrenheit"],
    position: "suffix",
    conversions: [{ threshold: Infinity, factor: 1, unit: "°F", separator: "" }]
  },
  hz: {
    aliases: ["Hz", "hz", "hertz"],
    position: "suffix",
    conversions: [
      { threshold: 1000, factor: 1, unit: "Hz" },
      { threshold: 1000000, factor: 1000, unit: "kHz" },
      { threshold: Infinity, factor: 1000000, unit: "MHz" }
    ]
  },
  rps: {
    aliases: ["rps", "per_second", "per second"],
    position: "suffix",
    conversions: [
      { threshold: 1000, factor: 1, unit: "/s", separator: "" },
      { threshold: Infinity, factor: 1000, unit: "k/s" }
    ]
  },
  rpm: {
    aliases: ["rpm", "per_minute", "per minute"],
    position: "suffix",
    conversions: [
      { threshold: 1000, factor: 1, unit: "/min", separator: "" },
      { threshold: Infinity, factor: 1000, unit: "k/min" }
    ]
  }
};

// Later families win a shared alias: "m" reads as meters, not minutes.
/** @type {Record<string, string>} */
const UNIT_ALIASES = {};

for (const [base_unit, config] of Object.entries(UNIT_CONFIG)) {
  for (const alias of config.aliases) UNIT_ALIASES[alias.toLowerCase()] = base_unit;
}

/** @param {string | null | undefined} units @returns {UnitConfig | undefined} */
function resolveUnitConfig(units) {
  if (!units) return undefined;

  const base_unit = UNIT_ALIASES[units.toLowerCase()];

  return base_unit ? UNIT_CONFIG[base_unit] : undefined;
}

/**
 * @param {{ value: string; conversion: UnitConversion; config: UnitConfig }} options
 * @returns {FormattedUnit}
 */
function placeUnit({ value, conversion, config }) {
  const converted = conversion.factor !== 1;

  if (config.position === "prefix") {
    return {
      value,
      prefixedUnit: conversion.unit,
      suffixedUnit: null,
      converted,
      formatted: `${conversion.unit}${value}`
    };
  }

  return {
    value,
    prefixedUnit: null,
    suffixedUnit: conversion.unit,
    converted,
    formatted: `${value}${conversion.separator ?? " "}${conversion.unit}`
  };
}

/**
 * A unit with no conversion table, or a value no conversion takes (NaN), prints after the value as
 * given.
 *
 * @param {{ number: number; units: string }} options
 * @returns {FormattedUnit}
 */
function formatUnconverted({ number, units }) {
  const value = number.toLocaleString("en-US");

  return {
    value,
    suffixedUnit: units,
    prefixedUnit: null,
    converted: false,
    formatted: `${value} ${units}`.trim()
  };
}

/**
 * A value in a pinned unit with exactly `round` decimals, so the values of one column line up. A
 * positive value too small for those decimals reads `<0.01 h` rather than a zero it is not.
 *
 * @param {{ number: number; conversion: UnitConversion; config: UnitConfig; round: number }} options
 * @returns {FormattedUnit}
 */
function formatInPinnedUnit({ number, conversion, config, round }) {
  const scaled = number / conversion.factor;
  const smallest = 10 ** -round;
  let value = scaled.toLocaleString("en-US", {
    minimumFractionDigits: round,
    maximumFractionDigits: round
  });

  if (scaled > 0 && scaled < smallest / 2) value = `<${smallest.toFixed(round)}`;

  return placeUnit({ value, conversion, config });
}

/**
 * @param {number | null} number
 * @param {string | null | undefined} units
 * @param {Object} [options]
 * @param {number} [options.round]
 * @param {boolean} [options.exact] - Set on surfaces that show one exact value (tooltips, gauges,
 *   data tables) rather than a compact axis tick. Currency units then keep both decimal places.
 * @param {string} [options.unit] - Prints the value in this unit of its family (`"h"` for `ms`,
 *   `"GB"` for `bytes`) with exactly `round` decimals, instead of the unit its own size picks, so a
 *   column of values shares one unit. `resolveColumnUnit` picks it. A unit outside the family is
 *   ignored.
 * @returns
 */
export function addUnits(number, units, options = { round: 2 }) {
  if (number === null || number === undefined) {
    return {
      value: "--",
      prefixedUnit: null,
      suffixedUnit: null,
      converted: false,
      formatted: "--"
    };
  }

  const round = typeof options?.round === "number" ? options.round : 2;
  const exact = options?.exact === true;
  const config = resolveUnitConfig(units);

  // A percentage that is not actually complete must never be rounded into one that is. Uptime lives
  // in the last digits — 99.9977 printed as "100%" tells a customer a period had no downtime when
  // it did, on a page their own customers read. Both ends are pinned to the nearest value the
  // chosen precision can still represent, so only a true 100 (or a true 0) prints as one.
  if (config === UNIT_CONFIG.percent) {
    const smallest_step = Number(`1e-${round}`);
    const rounded = Number(number.toFixed(round));

    if (number < 100 && rounded >= 100) number = 100 - smallest_step;
    else if (number > 0 && rounded <= 0) number = smallest_step;
  }

  const pinned_conversion = options?.unit
    ? config?.conversions.find((conversion) => conversion.unit === options.unit)
    : undefined;

  if (config && pinned_conversion) {
    return formatInPinnedUnit({ number, conversion: pinned_conversion, config, round });
  }

  number = Number(number.toFixed(round));

  if (!units) {
    return {
      value: number.toLocaleString("en-US"),
      prefixedUnit: null,
      suffixedUnit: null,
      converted: false,
      formatted: number.toLocaleString("en-US")
    };
  }

  if (!config) return formatUnconverted({ number, units });

  const conversion = config.conversions.find(({ threshold }) => number < threshold);

  if (!conversion) return formatUnconverted({ number, units });

  const scaled = number / conversion.factor;
  let value = scaled.toLocaleString("en-US");

  if (exact && config.exactFractionDigits !== undefined) {
    value = scaled.toLocaleString("en-US", {
      minimumFractionDigits: config.exactFractionDigits,
      maximumFractionDigits: config.exactFractionDigits
    });
  }

  return placeUnit({ value, conversion, config });
}

/**
 * The unit a column of values prints in: the one `addUnits` picks for the column's largest value,
 * with the decimals that keep about three significant digits on it. Every row shares both, so the
 * decimal points line up and a reader compares magnitudes by length instead of reading units. Pass
 * the result to `addUnits` as options. Null for units with a single unit to print (counts,
 * currencies, percentages, unknown units), whose values already share one, and for no values.
 *
 * @param {{ values: number[]; units: string | null | undefined }} options
 * @returns {ColumnUnit | null}
 */
export function resolveColumnUnit({ values, units }) {
  const config = resolveUnitConfig(units);

  if (!config || config.conversions.length < 2) return null;

  const finite_values = values.filter((value) => Number.isFinite(value));

  if (finite_values.length === 0) return null;

  const largest = finite_values.reduce((running, value) => Math.max(running, Math.abs(value)), 0);
  const conversion =
    config.conversions.find(({ threshold }) => largest < threshold) ??
    config.conversions[config.conversions.length - 1];

  const scaled = largest / conversion.factor;
  let round = 2;

  if (scaled >= 100) round = 0;
  else if (scaled >= 10) round = 1;

  return { unit: conversion.unit, round };
}
