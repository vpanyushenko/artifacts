import { getContext, setContext } from "svelte";

const KEY = Symbol("table-row");

/**
 * What a row's cells read from it: where it goes, what it is called, and which of its cells holds
 * its one tab stop (the first with a link) and its name (the first cell, by its id).
 *
 * @typedef {{
 *   readonly href: string | undefined;
 *   readonly label: string | undefined;
 *   readonly is_opening: boolean;
 *   readonly stop_index: number | undefined;
 *   readonly first_cell_id: string | undefined;
 *   claimLink: (column_index: number) => () => void;
 *   claimFirstCell: (column_index: number, cell_id: string) => () => void;
 * }} RowContext
 */

/** @param {RowContext} ctx */
export function setRowContext(ctx) {
  setContext(KEY, ctx);
}

/** @returns {RowContext | undefined} */
export function getRowContext() {
  return getContext(KEY);
}
