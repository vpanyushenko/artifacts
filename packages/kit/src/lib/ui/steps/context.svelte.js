import { createContext } from "svelte";

/** @typedef {{ readonly activeId: string }} Context */

/** @type {[() => Context, (context: Context) => Context, () => boolean]} */
const [getStepsContext, setStepsContext, hasStepsContext] = createContext();

/** @param {Context} context */
export function initContext(context) {
  return setStepsContext(context);
}

/** @returns {Context} */
export function getContext() {
  if (!hasStepsContext()) throw new Error("Step must be placed directly inside Steps");

  return getStepsContext();
}
