import { createContext } from "svelte";

/** @typedef {{ expanded: boolean; tone: "surface" | "frame" }} ToastContext */

/** @type {[() => ToastContext, (context: ToastContext) => ToastContext, () => boolean]} */
const [getToastContext, setToastContext, hasToastContext] = createContext();

/** @param {ToastContext} opts */
export function initContext(opts) {
  const ctx = $state(opts);

  setToastContext(ctx);
  return ctx;
}

/** @returns {ToastContext | undefined} */
export function getContext() {
  return hasToastContext() ? getToastContext() : undefined;
}
