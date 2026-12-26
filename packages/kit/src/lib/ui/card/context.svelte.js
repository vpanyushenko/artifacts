import { getContext, setContext } from "svelte";

/**
 * @typedef CardContext
 * @property {boolean} [has_header]
 * @property {boolean} [has_body]
 * @property {boolean} [has_footer]
 * @property {boolean} [is_modal_card]
 * @property {boolean} [is_drawer_card]
 */

/**
 * @param {string} id
 * @param {CardContext} [ctx]
 * @returns {CardContext}
 */
export function initCardContext(
  id,
  ctx = {
    has_body: false,
    has_header: false,
    has_footer: false,
    is_modal_card: false,
    is_drawer_card: false
  }
) {
  setContext(`card_${id}`, ctx);
  return getContext(`card_${id}`);
}

/**
 * @param {string} id
 * @returns {CardContext}
 */
export function getCardContext(id) {
  if (!id || typeof id !== "string") return {};
  if (id.startsWith("card_")) return getContext(id);

  return getContext(`card_${id}`);
}
