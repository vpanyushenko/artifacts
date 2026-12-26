import { getFormFieldErrors } from "./field-errors.js";

/**
 * Joins the Form a field sits in, which calls `clear` as a new submit starts, so the field shows
 * only what that save finds. A field's Label joins for it; a group's error, an address, and a
 * control shown on its own with no Label (a TextInput) join themselves. Outside a Form it does
 * nothing. Call it while the component initializes; it leaves the Form when the component goes.
 *
 * @param {() => void} clear Empties the errors the save can answer, never one that still holds.
 */
export function joinFormErrorClear(clear) {
  const field_errors = getFormFieldErrors();

  if (!field_errors) return;

  $effect(() => field_errors.addErrorClearer(clear));
}
