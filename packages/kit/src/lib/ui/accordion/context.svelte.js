import { getContext as get, setContext } from "svelte";

/** @param {{ get: () => boolean; set: (value: boolean) => void; getId: () => string }} binding */
export function initContext(binding) {
  const ctx = {
    get value() {
      return binding.get();
    },
    set value(value) {
      binding.set(value);
    },
    // When its header opened it (performance.now()), or null: Body scrolls only a section opened from
    // its header into view, unless the reader scrolled since; one opened by code stays put.
    /** @type {number | null} */
    opened_by_header_at: null,
    get root_id() {
      return binding.getId();
    },
    get header_id() {
      return `${binding.getId()}-header`;
    },
    get body_id() {
      return `${binding.getId()}-body`;
    }
  };

  setContext("is_open", ctx);
  return ctx;
}

/**
 * @returns {{
 *   value: boolean;
 *   opened_by_header_at: number | null;
 *   root_id: string;
 *   header_id: string;
 *   body_id: string;
 * }}
 */
export function getContext() {
  return get("is_open");
}
