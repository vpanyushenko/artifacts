import { getContext, setContext, untrack } from "svelte";

/** @typedef {import("./filter-values.js").FilterField} FilterField */

const FILTER_FIELDS_KEY = Symbol("filter-bar-fields");

/**
 * The fields a FilterBar's children declare, in the order the children are written. A child holds
 * its registration while mounted: a change to its props updates the field in place, and only
 * unmounting removes it.
 */
export function createFilterFieldList() {
  /** @type {{ registration: object; field: FilterField }[]} */
  let entries = $state.raw([]);
  let fields = $derived(entries.map((entry) => entry.field));

  return {
    get fields() {
      return fields;
    },
    /** @param {FilterField} field */
    register(field) {
      const registration = {};
      const index = entries.findIndex((entry) => entry.field.key === field.key);

      // A second field on a key takes the first one's place.
      entries =
        index >= 0
          ? entries.map((entry, position) => (position === index ? { registration, field } : entry))
          : [...entries, { registration, field }];

      return {
        /** @param {FilterField} next */
        update(next) {
          // A registration another field replaced on its key has no place left to update.
          if (!entries.some((entry) => entry.registration === registration)) return;

          // A key changed to one another field holds takes that field's place too.
          entries = entries
            .filter((entry) => entry.registration === registration || entry.field.key !== next.key)
            .map((entry) =>
              entry.registration === registration ? { registration, field: next } : entry
            );
        },
        remove() {
          entries = entries.filter((entry) => entry.registration !== registration);
        }
      };
    }
  };
}

/** The bar's field list, shared with its children through context. */
export function createFilterFields() {
  const registry = createFilterFieldList();

  setContext(FILTER_FIELDS_KEY, registry);

  return registry;
}

/**
 * Registers a child's field with the FilterBar around it, updating it whenever the field changes.
 *
 * @param {() => FilterField} readField
 */
export function registerFilterField(readField) {
  /** @type {ReturnType<typeof createFilterFields> | undefined} */
  const registry = getContext(FILTER_FIELDS_KEY);

  if (!registry) throw new Error("A filter field must be inside a FilterBar");

  /** @type {ReturnType<typeof registry.register> | undefined} */
  let registration;

  // Only the child's own props update it: registering reads the list it writes, which must not
  // count as something this effect depends on.
  $effect(() => {
    const field = readField();

    untrack(() => {
      if (registration) registration.update(field);
      else registration = registry.register(field);
    });
  });

  $effect(() => () => registration?.remove());
}

/**
 * The bar's chips, left to right: its pinned fields, then any other field with a value, then the
 * field whose list is open (one added from the menu stays while its list is open, even emptied).
 * Only registered fields show.
 *
 * @param {{
 *   fields: FilterField[];
 *   pinned_keys: string[];
 *   filters: Record<string, string>;
 *   open_key: string;
 * }} options
 */
export function listChipKeys({ fields, pinned_keys, filters, open_key }) {
  const field_keys = fields.map((field) => field.key);
  const keys = pinned_keys.filter((key) => field_keys.includes(key));

  for (const key of field_keys) {
    if (!keys.includes(key) && filters[key]) keys.push(key);
  }

  if (open_key && field_keys.includes(open_key) && !keys.includes(open_key)) keys.push(open_key);

  return keys;
}
