export type TableColumnWidth = "auto" | "content" | "fill" | `${number}rem` | `${number}%`;
export type TableColumnWrap = boolean | "anywhere";
export type TableColumnAlign = "left" | "right" | "center";

export type TableStreamStatus =
  "idle" | "running" | "paused" | "finishing" | "finished" | "stopped";

export interface TableStreamOptions {
  /** Outgoing rows move up and clear on finish; incoming rows enter at the top and remain. */
  direction?: "out" | "in";
  /** Fixed, single-line row height in pixels. */
  rowHeight?: number;
  /** Default viewport height in rows; the rendered window adapts to the actual container height. */
  visibleRows?: number;
  /** Presentation buffer only. Overflow skips older queued rows and increments droppedCount. */
  maxBufferedRows?: number;
  /** Defaults to "auto": pace the backlog up to 100 rows/s. A number sets a fixed speed. */
  rowsPerSecond?: "auto" | number;
}

/** Table's DOM binding; applications normally pass a TableStream<T>. */
export interface TableStreamBinding {
  readonly direction: "out" | "in";
  readonly rowHeight: number;
  readonly visibleRows: number;
  /** @internal Managed by Table's attachment. */
  attach(table: HTMLTableElement): () => void;
}

export interface TableStream<T> extends TableStreamBinding {
  readonly rows: readonly T[];
  readonly status: TableStreamStatus;
  readonly bufferedCount: number;
  readonly droppedCount: number;
  reset(rows?: T[]): void;
  start(): void;
  append(rows: T[]): void;
  pause(): void;
  resume(): void;
  stop(): void;
  /** Resolves true when drained, false if stopped, reset, or detached. Waits while paused. */
  finish(): Promise<boolean>;
}
