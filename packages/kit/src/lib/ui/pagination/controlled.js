/** @typedef {import("./types.d.ts").PaginationQuery} PaginationQuery */

/**
 * The page after the current one, at the current page size.
 *
 * @param {{ cursor: string; limit: number }} options
 * @returns {PaginationQuery}
 */
export function createNextPageQuery({ cursor, limit }) {
  return { after: cursor, before: null, limit };
}

/**
 * The page before the current one, at the current page size.
 *
 * @param {{ cursor: string; limit: number }} options
 * @returns {PaginationQuery}
 */
export function createPreviousPageQuery({ cursor, limit }) {
  return { after: null, before: cursor, limit };
}

/**
 * The first page at a new page size. Both cursors drop, because a different page size puts the page
 * boundaries somewhere else.
 *
 * @param {number} limit
 * @returns {PaginationQuery}
 */
export function createPageSizeQuery(limit) {
  return { after: null, before: null, limit };
}
