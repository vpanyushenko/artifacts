import { browser } from "$app/env";
import { onDestroy } from "svelte";
import { createFormDraftPersistence } from "./form-draft-persistence.js";

/**
 * Creates opt-in, value-only form persistence during component initialization. Scope the key by
 * user, team, project, resource, new/edit, and draft version. Never supply secrets, schemas, or
 * validation errors. Only explicitly supplied fields are restored; JSON arrays and nullable values
 * are restored whole. No cross-tab synchronization or server-data merging occurs.
 *
 * @template {Record<string, import("./types.js").FormDraftValue>} T
 * @param {string} key
 * @param {T} initialValues
 * @param {{ storage?: "local" | "session"; maxBytes?: number }} [options]
 */
export function createFormDraft(key, initialValues, { storage = "local", maxBytes = 65_536 } = {}) {
  /** @type {Storage | undefined} */
  let store;

  try {
    if (browser) store = storage === "session" ? sessionStorage : localStorage;
  } catch {
    // Browser privacy settings may deny access to the storage property itself.
  }

  let persistence = createFormDraftPersistence({ key, initialValues, storage: store, maxBytes });
  let values = $state(persistence.values);
  let is_stored = $state(persistence.isStored);
  let is_persistent = $state(persistence.isPersistent);
  let is_destroyed = false;
  let dispose = () => {};

  function persist() {
    if (is_destroyed) return;

    persistence.write(values);
    is_stored = persistence.isStored;
    is_persistent = persistence.isPersistent;
  }

  if (browser) {
    dispose = $effect.root(() => {
      $effect(persist);
    });
  }

  function destroy() {
    if (is_destroyed) return;

    // Flush the final edit even if the drawer unmounts before its persistence effect runs.
    persist();
    is_destroyed = true;
    dispose();
  }

  onDestroy(destroy);

  return {
    get values() {
      return values;
    },
    set values(next) {
      values = next;
    },
    get isStored() {
      return is_stored;
    },
    get isPersistent() {
      return is_persistent;
    },
    /**
     * Switches a reused editor to a resource's draft after its saved/default values are loaded.
     *
     * @param {string} nextKey
     * @param {T} nextInitialValues
     * @returns {T}
     */
    restore(nextKey, nextInitialValues) {
      persist();
      persistence = createFormDraftPersistence({
        key: nextKey,
        initialValues: nextInitialValues,
        storage: store,
        maxBytes
      });

      values = persistence.values;
      is_stored = persistence.isStored;
      is_persistent = persistence.isPersistent;
      return values;
    },
    /** Removes the saved draft and makes current values the baseline for subsequent edits. */
    clear() {
      persistence.clear(values);
      is_stored = persistence.isStored;
      is_persistent = persistence.isPersistent;
    },
    /** Stops persistence; also called automatically when the owning component is destroyed. */
    destroy
  };
}
