/**
 * How a FilterBar's fields read and write their values. Each value is the query parameter the API
 * parses (`apps/api/src/validations/common.validations.js`), so the bar's `filters` read the same
 * whether they live in the address or in the page.
 *
 * A choice's `caption` is secondary text in a column at the right of its row, such as how many
 * records hold it. The chip names the choice by its label alone.
 *
 * A choice's `icon` is drawn before its label in the open list, in the shape a MenuItem takes. The
 * chip shows none, so it stays as narrow as its words.
 *
 * @typedef {{
 *   value: string;
 *   label: string;
 *   caption?: string;
 *   icon?: import("svelte").Component<{ class?: string }>;
 * }} FilterOption
 *
 * @typedef {{
 *   key: string;
 *   label: string;
 *   type: "choice" | "text" | "number" | "boolean" | "date";
 *   options: FilterOption[];
 *   operators: string[];
 *   isMultiple?: boolean;
 *   hasMoreOptions?: boolean;
 *   timezone?: string;
 * }} FilterField
 *
 *
 * @typedef {{ operator: string; values: string[] }} FilterValue
 */

export const CHOICE_FILTER_OPERATORS = [
  { value: "in", label: "is" },
  { value: "not_in", label: "is not" }
];

export const TEXT_FILTER_OPERATORS = [
  { value: "contains", label: "contains" },
  { value: "not_contains", label: "does not contain" },
  { value: "equals", label: "is" },
  { value: "not_equals", label: "is not" },
  { value: "starts_with", label: "starts with" },
  { value: "not_starts_with", label: "does not start with" },
  { value: "ends_with", label: "ends with" },
  { value: "not_ends_with", label: "does not end with" }
];

export const NUMBER_FILTER_OPERATORS = [
  { value: "equals", label: "is" },
  { value: "not_equals", label: "is not" },
  { value: "gt", label: "greater than" },
  { value: "gte", label: "at least" },
  { value: "lt", label: "less than" },
  { value: "lte", label: "at most" },
  { value: "between", label: "between" }
];

// A date takes a preset, or a day it is before or after, or two it is between.
export const DATE_FILTER_RANGES = [
  { value: "lt", label: "Before…" },
  { value: "gt", label: "After…" },
  { value: "between", label: "Between…" }
];

// The presets the API resolves in the viewer's timezone (`parseDateFilter`).
export const DATE_FILTER_PRESETS = [
  { value: "TODAY", label: "Today" },
  { value: "YESTERDAY", label: "Yesterday" },
  { value: "THIS_MONTH", label: "This month" },
  { value: "LAST_MONTH", label: "Last month" }
];

const PAGINATION_KEYS = ["after", "before", "limit"];

/** @param {FilterField} field @param {string} value */
export function findFilterOptionLabel(field, value) {
  return field.options.find((option) => option.value === value)?.label ?? value;
}

/** @param {string} value */
function isNumber(value) {
  return value.trim() !== "" && Number.isFinite(Number(value));
}

/** @param {string} value */
function isDate(value) {
  return value !== "" && !Number.isNaN(new Date(value).getTime());
}

/**
 * A field's query value as an operator and its values, or null when the field cannot read it.
 *
 * @param {FilterField} field
 * @param {string | null | undefined} raw
 * @returns {FilterValue | null}
 */
export function readFilterValue(field, raw) {
  if (!raw) return null;

  const separator = raw.indexOf(":");
  const operator = separator >= 0 ? raw.slice(0, separator) : "";
  const rest = separator >= 0 ? raw.slice(separator + 1) : raw;
  const parts = rest.split(",");
  const count = operator === "between" ? 2 : 1;

  if (field.type === "choice" && !field.isMultiple) {
    const is_known = field.options.some((option) => option.value === raw);

    return is_known ? { operator: "equals", values: [raw] } : null;
  }

  if (field.type === "choice") {
    const values = parts.filter((value) => field.options.some((option) => option.value === value));
    const is_known = separator < 0 || operator === "in" || operator === "not_in";

    if (!is_known || values.length === 0) return null;

    return { operator: operator === "not_in" ? "not_in" : "in", values };
  }

  if (field.type === "text") {
    const is_known = TEXT_FILTER_OPERATORS.some((candidate) => candidate.value === operator);

    return is_known && rest ? { operator, values: [rest] } : null;
  }

  if (field.type === "number") {
    const is_known = NUMBER_FILTER_OPERATORS.some((candidate) => candidate.value === operator);

    return is_known && parts.length === count && parts.every(isNumber)
      ? { operator, values: parts }
      : null;
  }

  if (field.type === "boolean") {
    return operator === "equals" && (rest === "true" || rest === "false")
      ? { operator, values: [rest] }
      : null;
  }

  const preset_name = (separator >= 0 ? operator : raw).toLowerCase();
  const preset = field.options.find((option) => option.value.toLowerCase() === preset_name);

  if (preset) return { operator: "preset", values: [preset.value] };

  const is_range = DATE_FILTER_RANGES.some((candidate) => candidate.value === operator);

  return is_range && parts.length === count && parts.every(isDate)
    ? { operator, values: parts }
    : null;
}

/**
 * The query value the API reads: `in:a,b`, `gte:10`, `THIS_MONTH:Europe/Paris`, or a single
 * choice's own value (`null`).
 *
 * @param {FilterField} field
 * @param {FilterValue} value
 */
export function formatFilterValue(field, value) {
  if (field.type === "choice" && !field.isMultiple) return value.values[0];

  if (field.type === "date" && value.operator === "preset") {
    return `${value.values[0]}:${field.timezone ?? "UTC"}`;
  }

  return `${value.operator}:${value.values.join(",")}`;
}

/** "Oct 12", as a chip shows a day. @param {string} value */
function describeDay(value) {
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** @param {FilterField} field @param {FilterValue} value */
function hasSeveralPicks(field, value) {
  return field.type === "choice" && field.isMultiple === true && value.values.length > 1;
}

/**
 * Several picks in words, the fullest first. "All", "all but" and "none" speak of every option, so a
 * field with more options than its list holds never says them.
 *
 * @param {FilterField} field
 * @param {FilterValue} value
 */
function listPickWordings(field, value) {
  const is_not = value.operator === "not_in";
  const prefix = is_not ? "not in" : "in";
  const labels = value.values.map((option) => findFilterOptionLabel(field, option));
  const unpicked = field.options.filter((option) => !value.values.includes(option.value));
  const is_every = !field.hasMoreOptions && unpicked.length === 0;

  if (is_not && is_every) return ["in none"];

  const wordings = [`${prefix} ${labels.join(", ")}`];

  if (is_every) return [...wordings, "in all"];

  if (!is_not && !field.hasMoreOptions && unpicked.length === 1) {
    wordings.push(`in all but ${unpicked[0].label}`);
  }

  return [...wordings, `${prefix} ${labels[0]} +${labels.length - 1}`];
}

/**
 * A value's wordings, the fullest first: its chip shows the first that fits. Several picks have a
 * few ("in Bug, Feature, Docs", "in all but Chore", "in Bug +2"), any other value one.
 *
 * @param {FilterField} field
 * @param {FilterValue} value
 */
export function listFilterWordings(field, value) {
  return hasSeveralPicks(field, value)
    ? listPickWordings(field, value)
    : [describeFilterValue(field, value)];
}

/**
 * A value in its shortest words: "Bug", "not Bug", "in all", "in Bug +2", "at least 10",
 * "after Oct 12".
 *
 * @param {FilterField} field
 * @param {FilterValue} value
 */
export function describeFilterValue(field, value) {
  const [first, second] = value.values;

  if (hasSeveralPicks(field, value)) {
    const wordings = listPickWordings(field, value);

    return wordings[wordings.length - 1];
  }

  if (field.type === "text") {
    const words = TEXT_FILTER_OPERATORS.find((candidate) => candidate.value === value.operator);

    return value.operator === "contains" ? `“${first}”` : `${words?.label} “${first}”`;
  }

  if (field.type === "number") {
    if (value.operator === "between") return `${first} to ${second}`;

    const words = NUMBER_FILTER_OPERATORS.find((candidate) => candidate.value === value.operator);

    return `${words?.label} ${first}`;
  }

  if (field.type === "date" && value.operator !== "preset") {
    if (value.operator === "lt") return `before ${describeDay(first)}`;
    if (value.operator === "gt") return `after ${describeDay(first)}`;

    return `${describeDay(first)} to ${describeDay(second)}`;
  }

  const label = findFilterOptionLabel(field, first);

  return value.operator === "not_in" ? `not ${label}` : label;
}

/**
 * The values the address holds for these fields. One a field cannot read is kept too: the API still
 * applies it, so its chip shows it as written and can clear it.
 *
 * @param {URLSearchParams} params
 * @param {FilterField[]} fields
 */
export function readFilterQuery(params, fields) {
  /** @type {Record<string, string>} */
  const filters = {};

  for (const field of fields) {
    const raw = params.get(field.key);

    if (raw) filters[field.key] = raw;
  }

  return filters;
}

/**
 * The query string for these filters and search, keeping every parameter the bar does not own
 * except the pagination cursor, which a new filter makes stale. Colons and commas stay readable, so
 * the address shows `status=in:active,blocked`.
 *
 * @param {{
 *   params: URLSearchParams;
 *   fields: FilterField[];
 *   filters: Record<string, string>;
 *   search_key: string;
 *   search: string;
 * }} options
 */
export function writeFilterQuery({ params, fields, filters, search_key, search }) {
  const next = new URLSearchParams(params);

  for (const key of PAGINATION_KEYS) next.delete(key);

  for (const field of fields) {
    next.delete(field.key);

    if (filters[field.key]) next.set(field.key, filters[field.key]);
  }

  if (search_key) {
    next.delete(search_key);

    if (search.trim()) next.set(search_key, search.trim());
  }

  const query = [...next.entries()]
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(value).replace(/%3A/g, ":").replace(/%2C/g, ",")}`
    )
    .join("&");

  return `?${query}`;
}

/** @param {Date} day */
export function startOfDay(day) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate());
}

/** @param {Date} day */
export function endOfDay(day) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999);
}
