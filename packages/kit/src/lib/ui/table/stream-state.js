/**
 * Bounded presentation state for Table streams. It never owns source records or network progress.
 *
 * @template T
 * @param {import("./types.d.ts").TableStreamOptions} [options]
 */
export function createTableStreamState(options = {}) {
  const direction = options.direction ?? "out";
  const rowHeight = options.rowHeight ?? 36;
  const visibleRows = options.visibleRows ?? 12;
  const maxBufferedRows = options.maxBufferedRows ?? 128;
  const rowsPerSecond = options.rowsPerSecond ?? "auto";

  if (direction !== "out" && direction !== "in")
    throw new Error('direction must be "out" or "in".');
  if (!Number.isFinite(rowHeight) || rowHeight < 24)
    throw new Error("rowHeight must be at least 24px.");
  if (!Number.isInteger(visibleRows) || visibleRows < 1 || visibleRows > 100)
    throw new Error("visibleRows must be between 1 and 100.");
  if (!Number.isInteger(maxBufferedRows) || maxBufferedRows < visibleRows + 1)
    throw new Error("maxBufferedRows must exceed visibleRows.");
  if (
    rowsPerSecond !== "auto" &&
    (!Number.isFinite(rowsPerSecond) || rowsPerSecond <= 0 || rowsPerSecond > 120)
  )
    throw new Error('rowsPerSecond must be "auto" or a number between 0 and 120.');

  let viewport_rows = visibleRows;
  /** @type {T[]} */
  let rows = [];
  /** @type {T[]} */
  let queue = [];
  /** @type {import("./types.d.ts").TableStreamStatus} */
  let status = "idle";
  let offset = 0;
  let dropped_count = 0;
  let revision = 0;
  let is_reduced_motion = false;
  let has_outgoing_started = false;
  let is_incoming_active = false;
  let is_finishing = false;
  let finish_remaining = 0;
  /** @type {Promise<boolean> | undefined} */
  let finish_promise;
  /** @type {((completed: boolean) => void) | undefined} */
  let resolve_finish;
  /** @type {Set<() => void>} */
  const listeners = new Set();

  function emit() {
    for (const listener of listeners) listener();
  }

  /** @param {boolean} completed */
  function settle(completed) {
    resolve_finish?.(completed);
    resolve_finish = undefined;
    finish_promise = undefined;
  }

  function complete() {
    if (direction === "out") rows = [];
    else rows = rows.slice(0, viewport_rows);

    queue = [];
    offset = 0;
    is_incoming_active = false;
    is_finishing = false;
    status = "finished";
    settle(true);
  }

  function flushReducedMotion() {
    if (!is_reduced_motion || status === "paused") return;
    if (direction === "out" && has_outgoing_started) {
      queue = queue.slice(-viewport_rows);
      rows = queue.slice();
    } else if (direction === "in" && queue.length) {
      rows = queue.slice(-viewport_rows).reverse().concat(rows).slice(0, viewport_rows);
      queue = [];
    }

    offset = 0;
    is_incoming_active = false;

    if (is_finishing) complete();
  }

  const model = {
    direction,
    rowHeight,
    visibleRows,
    maxBufferedRows,
    get rows() {
      return rows;
    },
    get status() {
      return status;
    },
    get offset() {
      return offset;
    },
    get bufferedCount() {
      return queue.length;
    },
    get droppedCount() {
      return dropped_count;
    },
    get revision() {
      return revision;
    },
    get needsFrame() {
      if (status !== "running" && status !== "finishing") return false;

      return (
        is_finishing ||
        (direction === "out"
          ? queue.length > viewport_rows
          : queue.length > 0 || is_incoming_active)
      );
    },
    /** @param {() => void} listener */
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** @param {T[]} [preview] Display-order preview, independent of the arrival queue. */
    reset(preview = []) {
      settle(false);
      rows = preview.slice(0, viewport_rows);
      queue = [];
      status = "idle";
      offset = dropped_count = 0;
      has_outgoing_started = is_incoming_active = is_finishing = false;
      revision++;
      emit();
    },
    start() {
      if (status === "running" || status === "paused" || is_finishing) return;

      settle(false);
      queue = [];
      offset = 0;
      has_outgoing_started = is_incoming_active = false;
      status = "running";
      emit();
    },
    /** @param {T[]} batch Arrival order; incoming streams show the newest arrival first. */
    append(batch) {
      if (!batch.length || is_finishing || (status !== "running" && status !== "paused")) return;

      const length = queue.length + batch.length;

      if (length > maxBufferedRows) {
        /** @type {T[]} */
        let head = [];

        if (direction === "out") {
          const first_rows = queue.length ? queue : batch;

          head = first_rows.slice(0, Math.min(viewport_rows + 1, maxBufferedRows - 1));
        }

        const tail_size = maxBufferedRows - head.length;
        /** @type {T[]} */
        let tail = [];

        if (tail_size && batch.length >= tail_size) tail = batch.slice(-tail_size);
        else if (tail_size) tail = queue.slice(-(tail_size - batch.length)).concat(batch);

        queue = head.concat(tail);
        dropped_count += length - maxBufferedRows;
      } else queue = queue.concat(batch);
      if (direction === "out") {
        has_outgoing_started = true;

        if (status !== "paused") rows = queue.slice(0, viewport_rows + 1);
      }

      flushReducedMotion();
      emit();
    },
    pause() {
      if (status !== "running" && status !== "finishing") return;

      status = "paused";
      emit();
    },
    resume() {
      if (status !== "paused") return;

      status = is_finishing ? "finishing" : "running";

      if (direction === "out" && has_outgoing_started) rows = queue.slice(0, viewport_rows + 1);

      flushReducedMotion();
      emit();
    },
    stop() {
      settle(false);
      queue = [];
      is_finishing = false;
      status = "stopped";
      emit();
    },
    finish() {
      if (finish_promise) return finish_promise;
      if (status === "finished") return Promise.resolve(true);
      if (status === "idle" || status === "stopped") return Promise.resolve(false);

      finish_promise = new Promise((resolve) => {
        resolve_finish = resolve;
      });

      const result = finish_promise;

      is_finishing = true;
      finish_remaining = 0.32;

      if (status !== "paused") {
        status = "finishing";

        if (!queue.length && !is_incoming_active) complete();
        else flushReducedMotion();
      }

      emit();
      return result;
    },
    /** @param {number} height Body viewport height, excluding the table header. */
    setViewportHeight(height) {
      if (!Number.isFinite(height) || height <= 0) return;

      const count = Math.max(1, Math.min(100, maxBufferedRows - 1, Math.ceil(height / rowHeight)));

      if (count === viewport_rows) return;

      viewport_rows = count;

      if (status === "paused" || status === "idle") return;
      if (direction === "out" && has_outgoing_started && status !== "stopped") {
        rows = queue.slice(0, viewport_rows + 1);
      } else rows = rows.slice(0, viewport_rows + (is_incoming_active ? 1 : 0));

      emit();
    },
    /** @param {boolean} value */
    setReducedMotion(value) {
      is_reduced_motion = value;

      if (status === "running" || status === "finishing") flushReducedMotion();

      emit();
    },
    /** @param {number} seconds Animation time, excluding pauses and time off screen. */
    advance(seconds) {
      if (!model.needsFrame || !Number.isFinite(seconds) || seconds <= 0) return;

      const dt = Math.min(seconds, 0.05);

      if (is_reduced_motion) {
        flushReducedMotion();
        emit();
        return;
      }

      let available = queue.length + (is_incoming_active ? 1 : 0);

      if (direction === "out")
        available = is_finishing ? queue.length : Math.max(0, queue.length - viewport_rows);

      const speed = rowsPerSecond === "auto" ? Math.min(100, available / 0.24) : rowsPerSecond;
      let distance = (is_finishing ? available / Math.max(0.016, finish_remaining) : speed) * dt;

      if (direction === "out") {
        const progress = -offset / rowHeight + distance;
        const removed = Math.min(available, Math.floor(progress));

        if (removed) {
          queue.splice(0, removed);
          rows = queue.slice(0, viewport_rows + 1);
        }

        offset = available > removed ? -(progress - removed) * rowHeight : 0;
      } else {
        while (distance > 0 && (queue.length || is_incoming_active)) {
          if (!is_incoming_active) {
            rows = [/** @type {T} */ (queue.shift()), ...rows].slice(0, viewport_rows + 1);
            offset = -rowHeight;
            is_incoming_active = true;
          }

          const moved = Math.min(distance, -offset / rowHeight);

          offset = Math.min(0, offset + moved * rowHeight);
          distance -= moved;

          if (offset > -0.001) {
            offset = 0;
            is_incoming_active = false;
            rows = rows.slice(0, viewport_rows);
          }
        }
      }

      if (is_finishing) {
        finish_remaining -= dt;

        if (finish_remaining <= 0 || (!queue.length && !is_incoming_active)) {
          if (direction === "in")
            rows = queue.slice(-viewport_rows).reverse().concat(rows).slice(0, viewport_rows);

          complete();
        }
      }

      emit();
    }
  };

  return model;
}
