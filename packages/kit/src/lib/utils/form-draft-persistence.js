import { decideCachePersistence } from "./cache-persistence.js";

/**
 * Restores only fields that the caller opted into. Arrays and nullable values are complete values;
 * callers must exclude secrets from them just as they do from scalar fields.
 *
 * @param {import("./types.js").FormDraftValue} initial
 * @param {import("./types.js").FormDraftValue | undefined} stored
 * @returns {import("./types.js").FormDraftValue}
 */
function restoreDraftValue(initial, stored) {
  if (stored === undefined) return initial;
  if (initial === null) return stored;
  if (Array.isArray(initial)) return Array.isArray(stored) ? stored : initial;
  if (stored === null) return typeof initial === "object" ? initial : null;
  if (typeof initial !== typeof stored) return initial;
  if (typeof initial !== "object") return stored;
  if (typeof stored !== "object" || Array.isArray(stored)) return initial;

  return Object.fromEntries(
    Object.entries(initial).map(([key, value]) => [key, restoreDraftValue(value, stored[key])])
  );
}

/**
 * Owns the storage lifecycle independently of Svelte's component lifecycle.
 *
 * @template {Record<string, import("./types.js").FormDraftValue>} T
 * @param {{ key: string; initialValues: T; storage?: Storage; maxBytes: number }} options
 */
export function createFormDraftPersistence({ key, initialValues, storage, maxBytes }) {
  const initial_snapshot = JSON.stringify(initialValues);
  const initial_values = JSON.parse(initial_snapshot);
  let baseline = initial_snapshot;
  let last_snapshot = initial_snapshot;
  let is_stored = false;
  let is_persistent = Boolean(storage);
  /** @type {T} */
  let values = JSON.parse(initial_snapshot);

  function remove() {
    is_stored = false;
    try {
      storage?.removeItem(key);
    } catch {
      is_persistent = false;
    }
  }

  function disable() {
    remove();
    is_persistent = false;
  }

  try {
    const stored = storage?.getItem(key);

    if (stored) {
      const serialized_length = new TextEncoder().encode(stored).byteLength;

      if (decideCachePersistence({ serialized_length, max_bytes: maxBytes }) === "drop") {
        disable();
      } else {
        const parsed = JSON.parse(stored);

        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          values = JSON.parse(JSON.stringify(restoreDraftValue(initial_values, parsed)));
          is_stored = true;
        } else {
          remove();
        }
      }
    }
  } catch {
    remove();
  }

  /** @param {T} current */
  function serialize(current) {
    return JSON.stringify(restoreDraftValue(initial_values, current));
  }

  /** @param {T} current */
  function write(current) {
    if (!is_persistent) return;

    try {
      const snapshot = serialize(current);

      if (snapshot === baseline) {
        if (is_stored) remove();
      } else if (snapshot !== last_snapshot) {
        const serialized_length = new TextEncoder().encode(snapshot).byteLength;

        if (decideCachePersistence({ serialized_length, max_bytes: maxBytes }) === "drop") {
          disable();
          return;
        }

        storage?.setItem(key, snapshot);
        is_stored = true;
      }

      last_snapshot = snapshot;
    } catch {
      // A failed write must not leave an older draft waiting to reappear on the next visit.
      disable();
    }
  }

  /** @param {T} current */
  function clear(current) {
    baseline = serialize(current);
    last_snapshot = baseline;
    remove();
  }

  return {
    values,
    write,
    clear,
    get isStored() {
      return is_stored;
    },
    get isPersistent() {
      return is_persistent;
    }
  };
}
