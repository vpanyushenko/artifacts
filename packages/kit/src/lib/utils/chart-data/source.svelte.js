// Changed from Tailglow's: scripts/kit/copy.ts took out what only Tailglow can use.
import { onDestroy, untrack } from "svelte";
import { createChartDataController } from "./controller.js";
import { chartCacheKey } from "./ranges.js";

/**
 * Component-owned reactive query. The function reads reactive inputs; Kit runs requests, cancels
 * superseded consumers, and keeps displayed data during background refresh. Sources can be shared.
 *
 * @template T
 * @param {{
 *   read: (
 *     query: import("./types.js").ChartQuery,
 *     options?: import("./types.js").ChartReadOptions
 *   ) => Promise<import("./types.js").ChartDataResult<T>>;
 *   peek: (
 *     query: import("./types.js").ChartQuery,
 *     options?: import("./types.js").ChartReadOptions
 *   ) => import("./types.js").ChartDataResult<T> | undefined;
 * }} source
 * @param {() => import("./types.js").ChartQuery | null} getQuery
 * @param {{ live?: { every: number; when?: () => boolean }; select?: (data: T) => any[] }} [options]
 */
function createQuery(source, getQuery, options = {}) {
  const every = options.live?.every ?? 60_000;

  if (!Number.isFinite(every) || every <= 0)
    throw new RangeError("A live query needs a positive refresh interval.");

  /** @type {import("./types.js").ChartDataResult<T> | undefined} */
  let result = $state.raw();
  /** @type {unknown} */
  let error = $state.raw();
  let loading = $state(false);
  let refreshing = $state(false);
  let result_query_key = "";
  let generation = 0;
  let disposed = false;
  /** @type {AbortController | undefined} */
  let controller;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let timer;

  /** @param {import("./types.js").ChartQuery | null} query @param {boolean} [refresh] */
  async function load(query, refresh = false) {
    const version = ++generation;

    controller?.abort();
    controller = new AbortController();

    const signal = controller.signal;
    let background = false;

    error = undefined;
    try {
      if (!query || disposed) {
        result = undefined;
        result_query_key = "";
        return;
      }

      const query_key = chartCacheKey(query);
      const hit = source.peek(query, { freshFor: every, refresh });

      if (hit) {
        result = hit;
        result_query_key = query_key;
        return hit;
      }

      background = refresh && Boolean(result) && result_query_key === query_key;

      if (!background) result = undefined;

      loading = !background;
      refreshing = background;

      const response = await source.read(query, { signal, refresh, freshFor: every });

      if (version === generation && !disposed) {
        result = response;
        result_query_key = query_key;
      }

      return response;
    } catch (cause) {
      if (!signal.aborted && version === generation) {
        error = cause;

        if (!background) result = undefined;
      }
    } finally {
      if (version === generation) loading = refreshing = false;
    }
  }

  $effect(() => {
    const query = $state.snapshot(getQuery());

    untrack(() => {
      void load(query);
    });

    if (options.live)
      timer = setInterval(() => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
        if (options.live?.when && !options.live.when()) return;
        // A slow request is allowed to finish instead of being cancelled every polling interval.
        if (!loading && !refreshing) void load($state.snapshot(untrack(getQuery)), true);
      }, every);

    return () => {
      generation++;
      controller?.abort();
      clearInterval(timer);
    };
  });

  onDestroy(() => {
    disposed = true;
    generation++;
    controller?.abort();
    clearInterval(timer);
  });

  const rows = $derived.by(() => {
    /** @type {any[]} */
    let selected_rows = [];

    if (result && options.select) selected_rows = options.select(result.data);
    else if (result) selected_rows = result.rows;

    return selected_rows;
  });

  return {
    get data() {
      return result?.data;
    },
    get rows() {
      return rows;
    },
    get interval() {
      return result?.interval;
    },
    get completeThrough() {
      return result?.completeThrough;
    },
    get loading() {
      return loading;
    },
    get refreshing() {
      return refreshing;
    },
    get error() {
      return error;
    },
    get fromCache() {
      return result?.fromCache ?? false;
    },
    refresh: () => load($state.snapshot(untrack(getQuery)), true)
  };
}

/**
 * Create an isolated data source with automatic in-memory range caching. Rendering still receives
 * ordinary data props. Use read/peek outside a component; query must be created during
 * initialization.
 *
 * @template Raw,T
 * @param {import("./types.js").ChartDataSourceOptions<Raw, T>} options
 */
export function createChartDataSource(options) {
  const source = createChartDataController(options);

  return Object.assign(source, {
    /**
     * @param {() => import("./types.js").ChartQuery | null} input @param {Parameters<typeof
     *   createQuery<T>>[2]} [options]
     */
    query: (input, options) => createQuery(source, input, options)
  });
}
