import { getContext as get, setContext } from "svelte";

/** @param {{ id: string }} options */
export function initContext(options = { id: "" }) {
  const ctx = $state(options);

  setContext("table_footer_context", ctx);
  return ctx;
}

export function getFooterContext() {
  return get("table_footer_context");
}
