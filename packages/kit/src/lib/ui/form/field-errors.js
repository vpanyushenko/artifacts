import { createContext } from "svelte";

/**
 * What a Form knows of the fields inside it: each field's label adds a way to clear its error, and
 * the form clears them all as a new submit starts, so a field shows only what that attempt finds. A
 * field tells the form when a save puts an error on it, so the form can bring it into view.
 *
 * @typedef {{
 *   addErrorClearer: (clear: () => void) => () => void;
 *   reportError: () => void;
 * }} FormFieldErrors
 */

/**
 * @type {[
 *   () => FormFieldErrors,
 *   (context: FormFieldErrors) => FormFieldErrors,
 *   () => boolean
 * ]}
 */
const [getFormFieldErrorsContext, setFormFieldErrorsContext, hasFormFieldErrorsContext] =
  createContext();

/**
 * @param {() => void} [onError] Called when a field reports that a save put an error on it.
 * @returns {FormFieldErrors & { clearErrors: () => void }}
 */
export function initFormFieldErrors(onError) {
  /** @type {Set<() => void>} */
  const clearers = new Set();

  const field_errors = {
    /** @param {() => void} clear */
    addErrorClearer(clear) {
      clearers.add(clear);

      return () => {
        clearers.delete(clear);
      };
    },
    clearErrors() {
      for (const clear of clearers) clear();
    },
    reportError() {
      onError?.();
    }
  };

  setFormFieldErrorsContext(field_errors);
  return field_errors;
}

/** @returns {FormFieldErrors | undefined} */
export function getFormFieldErrors() {
  return hasFormFieldErrorsContext() ? getFormFieldErrorsContext() : undefined;
}
