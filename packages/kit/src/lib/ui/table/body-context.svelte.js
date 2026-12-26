import { getContext, setContext } from "svelte";

const TABLE_BODY_CONTEXT_KEY = "table_body_context";

/** @typedef {{ readonly highlightRows: "opening" | "all" }} TableBodyContext */

/**
 * What a body tells its rows: which of them light under the pointer and keyboard focus, those that
 * open something or every one.
 *
 * @param {TableBodyContext} context
 */
export function setTableBodyContext(context) {
  setContext(TABLE_BODY_CONTEXT_KEY, context);

  return context;
}

/** @returns {TableBodyContext | undefined} */
export function getTableBodyContext() {
  return getContext(TABLE_BODY_CONTEXT_KEY);
}
