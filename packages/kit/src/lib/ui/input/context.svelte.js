import { getContext as get, setContext } from "svelte";
import { joinFormErrorClear } from "../form/join-form-error-clear.svelte.js";

/**
 * @param {{
 *   id: string;
 *   value: any;
 *   error: string;
 *   disabled: boolean;
 *   loading: boolean;
 *   placeholder: string;
 *   error_id?: string;
 *   error_line?: "label" | "caption" | "control" | "none";
 *   has_caption?: boolean;
 *   clear_error?: () => void;
 * }} opts
 *   `error_line` is where the field's error shows in words: in its Label's place, in its caption's
 *   place when it has a caption and no label, in a tooltip by its control when it has neither (the
 *   default, unset), or nowhere, with a summary elsewhere. `has_caption` is set by its Caption, and
 *   `clear_error` empties the save's error, by whoever holds it (its Label, or the control
 *   itself).
 */
export function initContext(opts) {
  const ctx = $state(opts);

  setContext("store", ctx);
  return ctx;
}

export function getContext() {
  return get("store");
}

/**
 * The id of a Label's error line for a field.
 *
 * @param {string} field_id
 */
export function getFieldErrorId(field_id) {
  return `${field_id}-error`;
}

/**
 * The id a control names as its description (`aria-describedby`) while its field has an error: the
 * element that shows that error, which whatever renders it puts on the field's context as
 * `error_id` (the field's Label for its error line, or a summary it names in its place). None while
 * nothing on screen shows the error, so a control never points at an element that isn't there.
 *
 * @param {{ error: string; error_id?: string }} ctx
 */
export function getFieldErrorDescriptionId(ctx) {
  return ctx.error && ctx.error_id ? ctx.error_id : undefined;
}

/**
 * A control's field context: the one its Input or Label shares with it, or its own when it is shown
 * on its own (a TextInput with no Label). One on its own joins the Form it sits in itself, which
 * clears its error as a new submit starts, as a Label does for the field it labels.
 *
 * @param {() => void} clearError Empties the control's own error.
 * @param {Parameters<typeof initContext>[0]} opts
 */
export function initFieldContext(clearError, opts) {
  const parent = getContext();

  if (parent) return parent;

  const ctx = initContext(opts);
  const clear = () => {
    clearError();
    ctx.error = "";
  };

  ctx.clear_error = clear;
  joinFormErrorClear(clear);

  return ctx;
}
