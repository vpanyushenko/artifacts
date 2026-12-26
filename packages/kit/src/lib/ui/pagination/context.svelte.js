import { getContext as get, setContext } from "svelte";

/**
 * @typedef PaginationContext
 * @property {number} limit
 * @property {number} count - Rows in this page
 * @property {number} offset - 0-indexed position of first row in this page
 * @property {number | null} total - Exact total, or null when the feed cannot provide one
 * @property {string | null} nextCursor
 * @property {string | null} prevCursor
 * @property {string} limit_key
 * @property {string} after_key
 * @property {string} before_key
 * @property {`${string}:${string}`} depends
 * @property {import("./types.d.ts").PaginationPageChange | undefined} onpage - Given, the controls
 *   hand it their query instead of navigating
 */

/**
 * Initialize the shared pagination state for the wrapper + buttons + label.
 *
 * @param {PaginationContext} options
 * @returns {PaginationContext}
 */
export function initContext(options) {
  const ctx = $state(options);

  setContext("pagination_context", ctx);
  return ctx;
}

/** @returns {PaginationContext} */
export function getContext() {
  return get("pagination_context");
}
