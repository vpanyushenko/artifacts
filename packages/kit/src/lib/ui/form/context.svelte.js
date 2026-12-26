import { createContext } from "svelte";

/** @typedef {{ inputs: Record<string, any>; schema: Record<string, any> }} FormContext */

/** @type {[() => FormContext, (context: FormContext) => FormContext, () => boolean]} */
const [getFormContext, setFormContext, hasFormContext] = createContext();

/** @param {FormContext} opts */
export function initContext({ inputs, schema }) {
  const ctx = $state({ inputs, schema });

  setFormContext(ctx);
  return ctx;
}

/** @returns {FormContext | undefined} */
export function getContext() {
  return hasFormContext() ? getFormContext() : undefined;
}
