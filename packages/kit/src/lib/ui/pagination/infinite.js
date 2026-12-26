const MAX_PREFETCH_RATIO = 2;

/**
 * @typedef {{ id: number; generation: number; cursor: string }} InfiniteRequest
 *
 * @typedef {{
 *   generation: number;
 *   feedKey: unknown;
 *   nextRequestId: number;
 *   activeRequest: InfiniteRequest | null;
 *   failedCursor: string | null;
 *   statusMessage: string;
 * }} InfiniteRequestState
 */

/**
 * Convert a root-relative prefetch ratio into the pixel margin consumed by IntersectionObserver.
 * The cap prevents accidental values from observing several screens of content at once.
 *
 * @param {number} root_height
 * @param {number} prefetch_ratio
 */
export function getPrefetchDistance(root_height, prefetch_ratio) {
  if (!Number.isFinite(root_height) || !Number.isFinite(prefetch_ratio)) return 0;

  const safe_height = Math.max(0, root_height);
  const safe_ratio = Math.min(MAX_PREFETCH_RATIO, Math.max(0, prefetch_ratio));

  return Math.round(safe_height * safe_ratio);
}

/** @param {unknown} feedKey @returns {InfiniteRequestState} */
export function createInfiniteRequestState(feedKey) {
  return {
    generation: 0,
    feedKey,
    nextRequestId: 1,
    activeRequest: null,
    failedCursor: null,
    statusMessage: ""
  };
}

/**
 * A changed feed key starts a new request generation. Any Promise from the previous generation may
 * still settle, but its token can no longer mutate this state.
 *
 * @param {InfiniteRequestState} state
 * @param {unknown} feedKey
 * @returns {InfiniteRequestState}
 */
export function resetInfiniteRequestState(state, feedKey) {
  if (Object.is(state.feedKey, feedKey)) return state;

  return {
    generation: state.generation + 1,
    feedKey,
    nextRequestId: state.nextRequestId,
    activeRequest: null,
    failedCursor: null,
    statusMessage: ""
  };
}

/**
 * @param {InfiniteRequestState} state
 * @param {string} cursor
 * @returns {{ state: InfiniteRequestState; request: InfiniteRequest | null }}
 */
export function startInfiniteRequest(state, cursor) {
  if (state.activeRequest) return { state, request: null };

  const request = {
    id: state.nextRequestId,
    generation: state.generation,
    cursor
  };

  return {
    state: {
      ...state,
      nextRequestId: state.nextRequestId + 1,
      activeRequest: request,
      failedCursor: null,
      statusMessage: "Loading more results"
    },
    request
  };
}

/** @param {InfiniteRequestState} state @param {InfiniteRequest | null} request */
function isCurrentRequest(state, request) {
  return Boolean(
    request &&
    state.activeRequest?.id === request.id &&
    state.activeRequest.generation === request.generation &&
    state.generation === request.generation
  );
}

/**
 * @param {InfiniteRequestState} state
 * @param {InfiniteRequest | null} request
 * @param {string | null} nextCursor
 * @returns {{ state: InfiniteRequestState; outcome: "loaded" | "no-advance" | "stale" }}
 */
export function resolveInfiniteRequest(state, request, nextCursor) {
  if (!isCurrentRequest(state, request)) return { state, outcome: "stale" };

  if (nextCursor === request?.cursor) {
    return {
      state: {
        ...state,
        activeRequest: null,
        failedCursor: request.cursor,
        statusMessage:
          "Unable to load more results because the cursor did not advance. Use Retry loading more to try again."
      },
      outcome: "no-advance"
    };
  }

  return {
    state: {
      ...state,
      activeRequest: null,
      failedCursor: null,
      statusMessage: "More results loaded"
    },
    outcome: "loaded"
  };
}

/**
 * @param {InfiniteRequestState} state
 * @param {InfiniteRequest | null} request
 * @returns {{ state: InfiniteRequestState; outcome: "failed" | "stale" }}
 */
export function rejectInfiniteRequest(state, request) {
  if (!isCurrentRequest(state, request)) return { state, outcome: "stale" };

  return {
    state: {
      ...state,
      activeRequest: null,
      failedCursor: request?.cursor ?? null,
      statusMessage: "Unable to load more results. Use Retry loading more to try again."
    },
    outcome: "failed"
  };
}

/** @param {InfiniteRequestState} state @param {string | null} cursor */
export function hasInfiniteRequestError(state, cursor) {
  return cursor !== null && state.failedCursor === cursor;
}
