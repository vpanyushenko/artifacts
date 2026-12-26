import { dev } from "$app/env";
import { getContext, setContext } from "svelte";

/** @typedef {import("./types.d.ts").TableColumnAlign} TableColumnAlign */
/** @typedef {import("./types.d.ts").TableColumnWidth} TableColumnWidth */
/** @typedef {import("./types.d.ts").TableColumnWrap} TableColumnWrap */
/** @typedef {"align" | "width" | "wrap"} TableColumnProperty */
/** @typedef {TableColumnAlign | TableColumnWidth | TableColumnWrap} TableColumnPropertyValue */
/**
 * @typedef {{
 *   align?: TableColumnAlign;
 *   width?: TableColumnWidth;
 *   wrap?: TableColumnWrap;
 * }} TableColumnProperties
 */

const REGISTRY_KEY = Symbol("table-column-registry");
const COUNTER_KEY = Symbol("table-column-index-counter");

/**
 * @typedef {{
 *   registerProperty: (
 *     source: "header" | "cell",
 *     index: number,
 *     property: TableColumnProperty,
 *     value: TableColumnPropertyValue
 *   ) => () => void;
 *   resolveAlign: (index: number) => TableColumnAlign | undefined;
 *   resolveWidth: (index: number) => TableColumnWidth | undefined;
 *   resolveWrap: (index: number) => TableColumnWrap | undefined;
 * }} ColumnRegistry
 */

/** @typedef {{ claim: (span?: number) => number }} ColumnIndexCounter */

/**
 * Table-level column registry. Header cells and body cells synchronously publish whichever
 * alignment, width, and wrapping policy they declare into a shared, column-index-keyed store. A
 * header declaration wins property-by-property over a body declaration. Synchronous publication is
 * deliberate: during SSR the header renders before the body, so the first body cell can resolve the
 * header contract without waiting for a browser-only effect.
 *
 * @returns {ColumnRegistry}
 */
export function setColumnAlignRegistry() {
  /**
   * Reactive resolved properties that cells read. Header and body stores stay separate so an
   * omitted header property falls through to the body declaration for that property only.
   *
   * @type {Record<number, TableColumnProperties>}
   */
  const header_properties = $state({});
  /** @type {Record<number, TableColumnProperties>} */
  const cell_properties = $state({});
  /** @type {Record<"header" | "cell", Record<number, TableColumnProperties>>} */
  const resolved_properties = { header: header_properties, cell: cell_properties };
  /**
   * Exact property registrations are kept outside reactive state. The last mounted declaration for
   * a source owns that source's value; removing it restores the preceding declaration. This makes a
   * single body declaration available to every sibling row without losing earlier declarations as
   * rows mount and unmount.
   *
   * @type {Record<
   *   "header" | "cell",
   *   Record<
   *     number,
   *     Partial<Record<TableColumnProperty, { owner: symbol; value: TableColumnPropertyValue }[]>>
   *   >
   * >}
   */
  const property_registrations = { header: {}, cell: {} };
  /** @type {Record<string, true>} */
  const warned_conflicts = {};

  /**
   * @param {"header" | "cell"} source
   * @param {number} index
   * @param {TableColumnProperty} property
   */
  function registrationsFor(source, index, property) {
    const column = (property_registrations[source][index] ||= {});

    return (column[property] ||= []);
  }

  /**
   * @param {"header" | "cell"} source
   * @param {number} index
   * @param {TableColumnProperty} property
   */
  function syncProperty(source, index, property) {
    const registrations = registrationsFor(source, index, property);
    const latest = registrations[registrations.length - 1];
    const properties = resolved_properties[source];

    if (latest) {
      let column = properties[index];

      if (!column) {
        properties[index] = {};
        column = properties[index];
      }

      // @ts-ignore - the property/value pair is kept aligned by registerProperty's public types.
      column[property] = latest.value;
      return;
    }

    const column = properties[index];

    if (!column) return;

    delete column[property];

    if (Object.keys(column).length === 0) delete properties[index];
  }

  /**
   * @param {number} index
   * @param {TableColumnProperty} property
   */
  function warnForConflict(index, property) {
    if (!dev) return;

    const warning_key = `${index}:${property}`;

    if (warned_conflicts[warning_key]) return;

    const header_values = registrationsFor("header", index, property).map(
      (registration) => registration.value
    );

    const cell_values = registrationsFor("cell", index, property).map(
      (registration) => registration.value
    );

    const conflict = header_values.some((header_value) =>
      cell_values.some((cell_value) => cell_value !== header_value)
    );

    if (!conflict) return;

    warned_conflicts[warning_key] = true;
    // prettier-ignore
    console.warn(`[tglow-ui] Table column ${index + 1} has conflicting "${property}" values on TableHeaderCell and TableCell. The header value wins for the entire column.`);
  }

  /** @type {ColumnRegistry} */
  const registry = {
    registerProperty(source, index, property, value) {
      const owner = Symbol(`table-column-${index}-${property}`);
      const registrations = registrationsFor(source, index, property);

      registrations.push({ owner, value });
      syncProperty(source, index, property);
      warnForConflict(index, property);

      return () => {
        const owner_index = registrations.findIndex((registration) => registration.owner === owner);

        if (owner_index !== -1) registrations.splice(owner_index, 1);

        syncProperty(source, index, property);
      };
    },
    resolveAlign(index) {
      return resolved_properties.header[index]?.align ?? resolved_properties.cell[index]?.align;
    },
    resolveWidth(index) {
      return resolved_properties.header[index]?.width ?? resolved_properties.cell[index]?.width;
    },
    resolveWrap(index) {
      return resolved_properties.header[index]?.wrap ?? resolved_properties.cell[index]?.wrap;
    }
  };

  setContext(REGISTRY_KEY, registry);
  return registry;
}

/** @returns {ColumnRegistry | undefined} */
export function getColumnAlignRegistry() {
  return getContext(REGISTRY_KEY);
}

/**
 * Row-level column counter. Each header row and each body row sets a fresh counter; the cells
 * inside claim their column index in document order as they initialize (both the header row and
 * each body row count from 0, so column N in the header lines up with column N in every body row).
 * A cell that spans multiple columns claims that many indices, so the cells after it keep the
 * correct column index.
 *
 * @returns {ColumnIndexCounter}
 */
export function setColumnIndexCounter() {
  let next = 0;
  /** @type {ColumnIndexCounter} */
  const counter = {
    claim(span = 1) {
      const start = next;

      next += span > 0 ? span : 1;
      return start;
    }
  };

  setContext(COUNTER_KEY, counter);
  return counter;
}

/** @returns {ColumnIndexCounter | undefined} */
export function getColumnIndexCounter() {
  return getContext(COUNTER_KEY);
}
