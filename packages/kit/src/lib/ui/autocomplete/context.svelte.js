import { createContext } from "svelte";

/**
 * @typedef AutocompleteContext
 * @property {() => string} getListId
 * @property {() => boolean} isOpen
 * @property {() => HTMLElement | undefined} getEditorElement
 * @property {(index: number) => string} getOptionId
 * @property {(index: number) => boolean} isActive
 * @property {(item: any, index: number) => boolean} isDisabled
 * @property {() => string | undefined} getActiveOptionId
 * @property {() => "keyboard" | "pointer"} getInputModality
 * @property {() => void} focusEditor
 * @property {(item: any, index: number, source: "keyboard" | "pointer") => void} setActive
 * @property {(event: KeyboardEvent) => boolean} handleKeydown
 * @property {() => number} beginRefresh
 * @property {(direction?: "first" | "last", request?: number) => Promise<boolean>} refresh
 * @property {() => void} close
 * @property {() => void} resetActive
 * @property {(item: any, index: number) => Promise<boolean>} select
 * @property {(element: HTMLInputElement | HTMLTextAreaElement | undefined) => void} setEditorElement
 * @property {(element: HTMLElement | undefined) => void} setListElement
 */

/**
 * @type {[
 *   () => AutocompleteContext,
 *   (context: AutocompleteContext) => AutocompleteContext,
 *   () => boolean
 * ]}
 */
export const [getAutocompleteContext, setAutocompleteContext, hasAutocompleteContext] =
  createContext();
