import { tick } from "svelte";
import { createSubscriber } from "svelte/reactivity";
import { createTableStreamState } from "./stream-state.js";

/**
 * Create one controller per table. Append presentation samples, never treat its row count as
 * ingestion progress. Table owns attachment, animation frames, sizing, and motion preferences.
 *
 * @template T
 * @param {import("./types.d.ts").TableStreamOptions} [options]
 * @returns {import("./types.d.ts").TableStream<T>}
 */
export function createTableStream(options = {}) {
  const model = /** @type {ReturnType<typeof createTableStreamState<T>>} */ (
    createTableStreamState(options)
  );

  const track = createSubscriber((update) => model.subscribe(update));
  /** @type {Set<() => void>} */
  const views = new Set();
  let frame = 0;
  let previous_time = 0;

  function cancelFrame() {
    if (frame) cancelAnimationFrame(frame);

    frame = 0;
    previous_time = 0;
  }

  function wake() {
    for (const render of views) render();

    if (!views.size || !model.needsFrame) {
      cancelFrame();
      return;
    }

    if (!frame) frame = requestAnimationFrame(animate);
  }

  /** @param {number} now */
  function animate(now) {
    frame = 0;

    const dt = previous_time ? (now - previous_time) / 1000 : 0;

    previous_time = now;
    model.advance(dt);
    wake();
  }

  model.subscribe(wake);

  /** @param {HTMLTableElement} table */
  function attach(table) {
    const wrapper = table.parentElement;

    if (!wrapper) return () => {};

    let is_disposed = false;
    let is_locked = false;
    let measure_frame = 0;
    let revision = model.revision;
    const original_width = table.style.width;
    const original_min_width = table.style.minWidth;
    /** @type {Map<HTMLTableCellElement, { width: string; minWidth: string; maxWidth: string }>} */
    const original_cells = new Map();
    const preference = matchMedia("(prefers-reduced-motion: reduce)");

    function unlock() {
      for (const [cell, styles] of original_cells) Object.assign(cell.style, styles);
      original_cells.clear();
      table.style.width = original_width;
      table.style.minWidth = original_min_width;
      is_locked = false;
    }

    function measure() {
      measure_frame = 0;

      if (is_disposed || !wrapper) return;

      const header_height = table.tHead?.getBoundingClientRect().height;

      if (header_height)
        wrapper?.style.setProperty("--tg-stream-header-height", `${header_height}px`);

      model.setViewportHeight(wrapper.clientHeight - (table.tHead?.offsetHeight || 0));

      if (is_locked || !table.tBodies[0]?.rows.length) return;

      const cells = Array.from(table.tHead?.rows[0]?.cells ?? table.tBodies[0].rows[0].cells);
      const widths = cells.map((cell) => cell.getBoundingClientRect().width);
      const width = table.getBoundingClientRect().width;

      if (!widths.some((width) => width > 0)) return;

      cells.forEach((cell, index) => {
        original_cells.set(cell, {
          width: cell.style.width,
          minWidth: cell.style.minWidth,
          maxWidth: cell.style.maxWidth
        });

        cell.style.width = cell.style.minWidth = cell.style.maxWidth = `${widths[index]}px`;
      });

      table.style.width = `${width}px`;
      table.style.minWidth = `${width}px`;
      is_locked = true;
    }

    function scheduleMeasure() {
      if (!is_disposed && !measure_frame) measure_frame = requestAnimationFrame(measure);
    }

    function render() {
      wrapper?.style.setProperty("--tg-stream-offset", `${model.offset}px`);
      wrapper?.setAttribute("data-tg-stream-state", model.status);

      if (revision !== model.revision) {
        revision = model.revision;
        unlock();
        void tick().then(scheduleMeasure);
      }
    }

    function updateMotion() {
      model.setReducedMotion(preference.matches);
    }

    const observer = new MutationObserver(scheduleMeasure);

    observer.observe(table, { childList: true, subtree: true });

    const resize = new ResizeObserver(scheduleMeasure);

    resize.observe(wrapper);
    views.add(render);
    preference.addEventListener("change", updateMotion);
    updateMotion();
    void tick().then(scheduleMeasure);
    wake();
    return () => {
      is_disposed = true;

      if (measure_frame) cancelAnimationFrame(measure_frame);

      views.delete(render);
      observer.disconnect();
      resize.disconnect();
      preference.removeEventListener("change", updateMotion);
      unlock();
      wrapper.style.removeProperty("--tg-stream-offset");
      wrapper.style.removeProperty("--tg-stream-header-height");
      wrapper.removeAttribute("data-tg-stream-state");

      if (!views.size) {
        cancelFrame();
        model.stop();
      }
    };
  }

  return {
    direction: model.direction,
    rowHeight: model.rowHeight,
    visibleRows: model.visibleRows,
    get rows() {
      track();
      return model.rows;
    },
    get status() {
      track();
      return model.status;
    },
    get bufferedCount() {
      track();
      return model.bufferedCount;
    },
    get droppedCount() {
      track();
      return model.droppedCount;
    },
    reset: model.reset,
    start: model.start,
    append: model.append,
    pause: model.pause,
    resume: model.resume,
    stop: model.stop,
    finish: model.finish,
    attach
  };
}
