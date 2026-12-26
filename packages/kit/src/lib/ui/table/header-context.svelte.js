import { getContext as get, setContext } from "svelte";

/** @param {{ id: string }} options */
export function initContext(options = { id: "" }) {
  const ctx = $state(options);

  setContext("table_header_context", ctx);
  return ctx;
}

export function getHeaderContext() {
  return get("table_header_context");
}
