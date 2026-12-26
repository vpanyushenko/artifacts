import { getContext, setContext } from "svelte";

const TABLE_CONTEXT_KEY = "table_context";

/** @typedef {{ readonly size: "small" | "medium" }} TableContext */

/**
 * What a table tells its cells: how tall its rows are.
 *
 * @param {TableContext} context
 */
export function setTableContext(context) {
  setContext(TABLE_CONTEXT_KEY, context);

  return context;
}

/** @returns {TableContext | undefined} */
export function getTableContext() {
  return getContext(TABLE_CONTEXT_KEY);
}
