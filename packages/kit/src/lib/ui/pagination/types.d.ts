export type Pagination = {
  object: "pagination";
  limit: number;
  count: number;
  offset: number;
  sort: "asc" | "desc";
  nextCursor: string | null;
  prevCursor: string | null;
  total: number | null;
};

export type InfinitePaginationLoadRequest = Readonly<{
  signal: AbortSignal;
  feedKey: unknown;
}>;

export type InfinitePaginationLoadMore = (
  cursor: string,
  request: InfinitePaginationLoadRequest
) => Promise<void>;

/**
 * The page a control asks for: Next carries `after`, Previous carries `before`, and a new page size
 * drops both cursors.
 */
export type PaginationQuery = Readonly<{
  after: string | null;
  before: string | null;
  limit: number;
}>;

/**
 * Receives the query Next, Previous or the rows-per-page menu would navigate to. Given, the
 * controls never touch the URL: the caller fetches that page and replaces the pagination value
 * itself.
 */
export type PaginationPageChange = (query: PaginationQuery) => void;
