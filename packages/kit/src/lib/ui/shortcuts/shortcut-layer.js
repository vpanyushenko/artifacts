import { getContext, setContext } from "svelte";

const SHORTCUT_LAYER_KEY = Symbol("shortcut-layer");

/**
 * Makes everything inside a dialog the dialog's: a `<Shortcut>` placed in it runs, and is listed by
 * the command palette, only while the dialog is the layer on top. Called while a dialog component
 * sets up.
 *
 * @param {() => Element | null | undefined} getElement The dialog's element.
 */
export function setShortcutLayer(getElement) {
  setContext(SHORTCUT_LAYER_KEY, getElement);
}

/**
 * The element of the dialog a component sits in, or undefined on the page.
 *
 * @returns {(() => Element | null | undefined) | undefined}
 */
export function getShortcutLayer() {
  return getContext(SHORTCUT_LAYER_KEY);
}
