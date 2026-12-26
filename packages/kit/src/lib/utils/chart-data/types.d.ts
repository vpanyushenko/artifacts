import type { ChartBucketInterval } from "../../ui/chart/chart.js";

export type ChartRange = { startAt: Date; endAt: Date };
export type ChartQuery = {
  params?: Record<string, any>;
  opaque?: boolean;
  rolling?: string;
  range?: ChartRange | { last: string };
  startAt?: Date;
  endAt?: Date;
  interval?: ChartBucketInterval | "auto";
};
export type ChartRequest = ChartRange & {
  params: Record<string, any>;
  opaque?: boolean;
  rolling?: string;
  interval: ChartBucketInterval;
};
export type ChartSnapshot<T = any> = ChartRange & {
  data: T;
  interval: ChartBucketInterval;
  completeThrough: Date | null;
  reusable: boolean;
  stitchable?: boolean;
};
export type ChartCacheEntry<T = any> = ChartSnapshot<T> & {
  id: number;
  key: string;
  fetchedAt: number;
  accessedAt: number;
  order: number;
  queryStart: number;
  queryEnd: number;
  queryInterval: ChartBucketInterval;
};
export type ChartDataResult<T = any> = ChartSnapshot<T> & {
  rows: any[];
  fromCache: boolean;
};
export type ChartDataAdapter<Raw = any, T = Raw> = {
  version?: string;
  canReuse?: (request: ChartRequest) => boolean;
  /** Historical completeness may retreat when the source accepts corrections or late input. */
  hasMutableHistory?: boolean;
  bounds?: (request: ChartRequest) => ChartRange;
  normalize: (response: Raw, request: ChartRequest) => ChartSnapshot<T>;
  /** Reject incompatible snapshot sets before merging; false requests the whole range. */
  canMerge?: (parts: ChartCacheEntry<T>[], request: ChartRequest) => boolean;
  merge: (parts: ChartCacheEntry<T>[], request: ChartRequest) => T;
  rows?: (data: T, params: Record<string, any>) => any[];
  resolveInterval?: (query: ChartQuery, range: ChartRange) => ChartBucketInterval;
};
export type ChartCacheOptions =
  | false
  | {
      key?: unknown;
      duration?: number;
      maxEntries?: number;
    };
export type ChartReadOptions = {
  signal?: AbortSignal;
  refresh?: boolean;
  force?: boolean;
  freshFor?: number;
};
export type ChartDataSourceOptions<Raw = any, T = Raw> = {
  id?: string;
  fetchRange: (request: ChartRequest & { signal: AbortSignal }) => Promise<Raw>;
  adapter: ChartDataAdapter<Raw, T>;
  cache?: ChartCacheOptions;
  now?: () => number;
};
export type ChartDataEvent = {
  type: "hit" | "miss" | "stored" | "clear" | "invalidate" | "error";
  key?: string;
  request?: ChartRequest;
};
