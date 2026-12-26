import { browser } from "$app/env";
import { decideCachePersistence } from "./cache-persistence.js";

/** @type {WeakMap<object, () => void>} */
const cache_disposers = new WeakMap();

/**
 * Stops persistence and cross-tab synchronization for a cache created with `createCache`. Calling
 * this more than once for the same cache is safe.
 *
 * @param {object} cache
 */
export function destroyCache(cache) {
  const dispose = cache_disposers.get(cache);

  if (!dispose) return;

  dispose();
  cache_disposers.delete(cache);
}

/**
 * The fields of a record that hold a number, which are the fields `keepNewest` may order by.
 *
 * @template R
 * @typedef {{ [F in keyof R]-?: R[F] extends number | undefined ? F : never }[keyof R]} NumericField
 */

/**
 * Another tab's snapshot as this cache takes it. Each key listed in `keep_newest` holds records
 * with an `id`, ordered by a numeric field: an incoming record replaces this cache's copy only when
 * its number is the same or higher, or when this cache's copy holds no number there, and which
 * records stay follows the incoming list. An incoming record without a string `id` matches nothing
 * and is taken as it came. Every other key takes the incoming value.
 *
 * @param {Record<string, any>} current
 * @param {Record<string, any>} incoming
 * @param {object} keep_newest
 * @returns {Record<string, any>}
 */
function mergeKeepingNewest(current, incoming, keep_newest) {
  /** @type {Record<string, any>} */
  const merged = { ...incoming };

  for (const [key, field] of Object.entries(keep_newest)) {
    if (typeof field !== "string") continue;
    if (!Array.isArray(incoming[key]) || !Array.isArray(current[key])) continue;

    /** @type {Record<string, unknown>[]} */
    const incoming_records = incoming[key];
    /** @type {Record<string, unknown>[]} */
    const held_records = current[key];

    merged[key] = incoming_records.map((record) => {
      if (typeof record?.id !== "string") return record;

      const held = held_records.find((candidate) => candidate?.id === record.id);
      const held_value = held?.[field];
      const incoming_value = record?.[field];

      if (!held || typeof held_value !== "number") return record;

      return typeof incoming_value === "number" && incoming_value >= held_value ? record : held;
    });
  }

  return merged;
}

/**
 * Creates a reactive cache object that syncs with browser storage
 *
 * @template {Record<string, any>} T
 * @param {string} [key="cache"] - The storage key to use. Default is `"cache"`
 * @param {T} [initialValues={}] - Initial values with type information. Default is `{}`
 * @param {{
 *   sync?: boolean;
 *   storage?: "local" | "session";
 *   maxBytes?: number;
 *   keepNewest?: {
 *     [K in keyof T]?: T[K] extends readonly (infer R)[]
 *       ? [R] extends [{ id: string }]
 *         ? NumericField<R> & string
 *         : never
 *       : never;
 *   };
 * }} [options]
 *   Options. `sync` enables cross-tab sync via storage events (default: true, only applies to
 *   localStorage). `storage` selects the storage backend (default: "local"). `maxBytes` caps the
 *   serialized snapshot; a cache over the cap, or one storage refuses for quota, is removed from
 *   storage and stops persisting for the rest of the session (default: no cap). `keepNewest` maps a
 *   key holding a list whose every record has a string `id` to a numeric field that orders them,
 *   such as `teams` to `"revision"`: another tab's snapshot then replaces a record only with a copy
 *   whose number is the same or higher. The field must hold a number; a record held here without
 *   one, or a record without an `id`, takes the other tab's copy (default: the other tab's values
 *   replace these).
 * @returns {T}
 */
export function createCache(key = "cache", initialValues = /** @type {T} */ ({}), options) {
  const { sync = true, storage = "local", maxBytes, keepNewest } = options || {};

  if (!browser) {
    return initialValues;
  }

  const store = storage === "session" ? sessionStorage : localStorage;
  const stored = store.getItem(key);

  /** @type {T} */
  let initialState;

  try {
    if (stored) {
      const parsed = JSON.parse(stored);
      /** @type {Record<string, any>} */
      const merged = { ...initialValues };

      for (const k in parsed) {
        if (parsed[k] !== null || initialValues[k] === null || !(k in initialValues)) {
          merged[k] = parsed[k];
        }
      }

      initialState = /** @type {T} */ (merged);
    } else {
      initialState = { ...initialValues };
    }
  } catch (error) {
    console.error(`Error parsing ${key} cache:`, error);
    initialState = { ...initialValues };
  }

  const cache = $state(initialState);

  let persistence_disabled = false;

  /** @param {number} serialized_length */
  function disablePersistence(serialized_length) {
    persistence_disabled = true;
    // prettier-ignore
    console.warn(`Dropping the ${key} cache from storage at ${serialized_length} characters; it will not persist for the rest of this session.`);

    try {
      store.removeItem(key);
    } catch (error) {
      console.error(`Error clearing ${key} cache:`, error);
    }
  }

  const dispose = $effect.root(() => {
    $effect(() => {
      if (persistence_disabled) return;

      let serialized_length = 0;

      try {
        const serialized = JSON.stringify(cache);

        serialized_length = serialized.length;

        const budget = decideCachePersistence({ serialized_length, max_bytes: maxBytes });

        if (budget === "drop") {
          disablePersistence(serialized_length);
          return;
        }

        store.setItem(key, serialized);
      } catch (error) {
        const refusal = decideCachePersistence({
          serialized_length,
          max_bytes: maxBytes,
          error
        });

        if (refusal === "drop") {
          disablePersistence(serialized_length);
          return;
        }

        console.error(`Error saving ${key} cache:`, error);
      }
    });

    // Sync across tabs (only meaningful for localStorage)
    if (sync && storage === "local" && typeof window !== "undefined") {
      /** @param {StorageEvent} event */
      const handle_storage = (event) => {
        if (event.key === key && event.newValue) {
          try {
            /** @type {Record<string, any>} */
            const incoming = JSON.parse(event.newValue);

            Object.assign(
              cache,
              keepNewest ? mergeKeepingNewest(cache, incoming, keepNewest) : incoming
            );
          } catch (error) {
            console.error(`Error syncing ${key} cache across tabs:`, error);
          }
        }
      };

      window.addEventListener("storage", handle_storage);
      return () => window.removeEventListener("storage", handle_storage);
    }
  });

  cache_disposers.set(cache, dispose);

  return cache;
}
