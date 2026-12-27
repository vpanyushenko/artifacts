import { getContext, setContext } from "svelte";
import { prefersReducedMotion } from "svelte/motion";
import { readMotionRise, readMotionTiming } from "../../utils/motion.js";

const BODY_MOTION_KEY = Symbol("table-body-motion");
const SKELETON_ROWS_KEY = Symbol("table-skeleton-rows");

export const ROW_LOAD_STAGGER_MS = 28;
// Only the first rows stagger, so a 200-row page still finishes in about a third of a second.
export const ROW_LOAD_STAGGER_LIMIT = 10;
// An update that adds or removes more rows than this (a page turn, a new search) swaps them in place.
export const ROW_CHANGE_LIMIT = 3;

// What a table's wrapper wears while its edge glides, taken off. A background color of its own stays.
const EDGE_AT_REST = {
  overflowY: "",
  backgroundImage: "",
  backgroundPosition: "",
  backgroundSize: "",
  backgroundRepeat: "",
  backgroundAttachment: ""
};

/** @param {number} index */
export function resolveRowLoadDelay(index) {
  return Math.min(index, ROW_LOAD_STAGGER_LIMIT) * ROW_LOAD_STAGGER_MS;
}

/** @param {number} changed_count Rows one update added and removed. */
export function shouldAnimateRowChanges(changed_count) {
  return changed_count > 0 && changed_count <= ROW_CHANGE_LIMIT;
}

/**
 * @typedef {{ readonly element: HTMLTableRowElement | undefined }} MotionRow
 *
 * @typedef {{
 *   added: MotionRow[];
 *   leaving: HTMLTableRowElement[];
 *   tops_before: Map<Element, number>;
 *   is_animated: boolean | null;
 * }} RowChangeBatch
 *
 *
 * @typedef {import("svelte/transition").TransitionConfig} TransitionConfig
 *
 * @typedef {{
 *   enterRow: (row: MotionRow) => void;
 *   leaveRow: (node: HTMLTableRowElement) => TransitionConfig | (() => TransitionConfig);
 *   observe: (tbody: HTMLTableSectionElement) => () => void;
 * }} TableBodyMotion
 */

/**
 * The motion of one table body's rows. The rows of its first render are its load (staggered in when
 * `animateLoad`); rows that come and go after it are changes (when `animateChanges`: the rows below
 * glide apart and a new row fades into the gap, a removed row folds away and the rows below glide
 * up). Every row of one update joins one batch, decided in the microtask after the update, once the
 * batch's size is known.
 *
 * @param {{ readonly animateLoad: boolean; readonly animateChanges: boolean }} options
 * @returns {TableBodyMotion}
 */
export function createTableBodyMotion(options) {
  let has_rows = false;
  /** @type {MotionRow[]} */
  let load_rows = [];
  /** @type {RowChangeBatch | null} */
  let batch = null;
  /** @type {HTMLTableSectionElement | null} */
  let tbody = null;
  // Rows folding away, and where every row stood just before they go, for the rows below to glide
  // up from once they are removed.
  /** @type {Set<Node>} */
  const folding_rows = new Set();
  /** @type {Map<Element, number>} */
  let tops_before_removal = new Map();
  let tracking_frame = 0;
  /** @type {HTMLTableElement | null} */
  let table = null;
  // The table's edge's running glide, with that of what follows the body in the table.
  /** @type {Animation[]} */
  let edge_glides = [];
  // Each row's running glide, which a new glide takes over from where the row is drawn.
  /** @type {WeakMap<Element, Animation>} */
  const glides = new WeakMap();

  /** Where a row is drawn: its place in the layout plus any glide it is part way through. */
  function readDrawnTop(/** @type {HTMLTableRowElement} */ row) {
    const transform = getComputedStyle(row).transform;
    const offset = transform && transform !== "none" ? new DOMMatrixReadOnly(transform).m42 : 0;

    return row.offsetTop + offset;
  }

  /** Where the table's bottom edge is drawn: its height plus what is left of a glide's margin. */
  function readDrawnEdge(/** @type {HTMLTableElement} */ element) {
    return element.offsetHeight + (Number.parseFloat(getComputedStyle(element).marginBottom) || 0);
  }

  /**
   * Where each row is drawn, and under the table itself, where its bottom edge is.
   *
   * @returns {Map<Element, number>}
   */
  function readRowTops() {
    /** @type {Map<Element, number>} */
    const tops = new Map();

    for (const row of Array.from(tbody?.children ?? [])) {
      if (row instanceof HTMLTableRowElement) tops.set(row, readDrawnTop(row));
    }

    if (table) tops.set(table, readDrawnEdge(table));

    return tops;
  }

  // Rows move while one folds (the list scrolls, rows are added or drawn again), so where they stand
  // is read again every frame until the folding rows are removed, and the rows below glide from there.
  function trackTopsWhileFolding() {
    if (tracking_frame) return;

    const track = () => {
      if (folding_rows.size === 0 || !tbody) {
        tracking_frame = 0;
        return;
      }

      tops_before_removal = readRowTops();
      tracking_frame = requestAnimationFrame(track);
    };

    tracking_frame = requestAnimationFrame(track);
  }

  function readWrapper() {
    const wrapper = table?.closest("[data-tg-table-wrapper]");

    return wrapper instanceof HTMLElement ? wrapper : null;
  }

  function stopEdge() {
    const wrapper = readWrapper();

    edge_glides.forEach((glide) => glide.cancel());
    edge_glides = [];

    if (wrapper) Object.assign(wrapper.style, EDGE_AT_REST);
  }

  /**
   * Glides the table's bottom edge, and so all that stands under the table, from where it was drawn
   * on the rows' own spring. The table takes its new height at once, so the rest of the way is a
   * margin under it, less than nothing for rows on their way in.
   *
   * @param {number} edge_before
   */
  function glideEdge(edge_before) {
    if (!table || !tbody) return;

    stopEdge();

    const offset = edge_before - readDrawnEdge(table);

    if (Math.abs(offset) < 1) return;

    const { duration, css: easing } = readMotionTiming(table, { spring: "smooth" });
    const wrapper = readWrapper();

    if (wrapper) {
      // Rows on their way in stand past the edge until it reaches them, and those on their way up
      // can round a pixel past it, which would give the wrapper a scroll bar. One with a height of
      // its own that already scrolls (a SeriesTable's) goes on scrolling.
      const is_scrolling = table.offsetHeight > wrapper.clientHeight + 1;

      if (!is_scrolling) wrapper.style.overflowY = "hidden";
    }

    if (wrapper && offset > 0) {
      // The rows gliding up are drawn past the body's end, so its color goes on under them, in the
      // content's own place where the wrapper is scrolled.
      const color = getComputedStyle(tbody).backgroundColor;

      Object.assign(wrapper.style, {
        backgroundImage: `linear-gradient(${color}, ${color})`,
        backgroundPosition: `0 ${tbody.offsetTop + tbody.offsetHeight}px`,
        backgroundSize: "100% 0",
        backgroundRepeat: "no-repeat",
        backgroundAttachment: "local"
      });

      edge_glides.push(
        wrapper.animate([{ backgroundSize: `100% ${offset}px` }, { backgroundSize: "100% 0px" }], {
          duration,
          easing
        })
      );
    }

    // A footer in the table goes with its edge.
    for (let next = tbody.nextElementSibling; next; next = next.nextElementSibling) {
      edge_glides.push(
        next.animate([{ transform: `translateY(${offset}px)` }, { transform: "none" }], {
          duration,
          easing
        })
      );
    }

    const edge_glide = table.animate([{ marginBottom: `${offset}px` }, { marginBottom: "0px" }], {
      duration,
      easing,
      composite: "add"
    });

    edge_glides.push(edge_glide);
    edge_glide.onfinish = stopEdge;
  }

  /** @param {Map<Element, number>} tops_before @param {Set<Element>} skipped */
  function glideRows(tops_before, skipped) {
    const edge_before = table ? tops_before.get(table) : undefined;

    if (edge_before !== undefined) glideEdge(edge_before);

    for (const row of Array.from(tbody?.children ?? [])) {
      if (!(row instanceof HTMLTableRowElement) || skipped.has(row)) continue;

      const top_before = tops_before.get(row);

      if (top_before === undefined) continue;

      const offset = top_before - row.offsetTop;

      if (Math.abs(offset) < 1) continue;

      const glide = readMotionTiming(row, { spring: "smooth" });

      glides.get(row)?.cancel();
      glides.set(
        row,
        row.animate([{ transform: `translateY(${offset}px)` }, { transform: "none" }], {
          duration: glide.duration,
          easing: glide.css
        })
      );
    }
  }

  /** @param {RowChangeBatch} current */
  function isBatchAnimated(current) {
    current.is_animated ??=
      shouldAnimateRowChanges(current.added.length + current.leaving.length) &&
      !prefersReducedMotion.current;

    return current.is_animated;
  }

  function settleLoad() {
    const rows = load_rows;

    load_rows = [];
    has_rows = true;

    if (!options.animateLoad || prefersReducedMotion.current) return;

    rows.forEach((row, index) => {
      const element = row.element;

      if (!element) return;

      const load = readMotionTiming(element, { duration: "gentle" });

      element.animate(
        [
          { opacity: 0, transform: `translateY(${readMotionRise(element)}px)` },
          { opacity: 1, transform: "none" }
        ],
        {
          duration: load.duration,
          delay: resolveRowLoadDelay(index),
          easing: load.css,
          fill: "backwards"
        }
      );
    });
  }

  function settleBatch() {
    const current = batch;

    batch = null;

    if (!current || !tbody?.isConnected || !isBatchAnimated(current)) return;

    /** @type {Set<Element>} */
    const added_elements = new Set();

    for (const row of current.added) {
      const element = row.element;

      if (!element) continue;

      added_elements.add(element);

      // The row waits while the rows below glide apart, then fades into the gap they leave.
      const gap = readMotionTiming(element, { duration: "base" });
      const fade = readMotionTiming(element, { duration: "gentle" });

      element.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: fade.duration,
        delay: gap.duration,
        easing: fade.css,
        fill: "backwards"
      });
    }

    glideRows(current.tops_before, added_elements);

    if (current.leaving.length === 0) return;

    for (const row of current.leaving) folding_rows.add(row);

    tops_before_removal = readRowTops();
    trackTopsWhileFolding();
  }

  function openBatch() {
    if (!batch) {
      batch = { added: [], leaving: [], tops_before: readRowTops(), is_animated: null };
      queueMicrotask(settleBatch);
    }

    return batch;
  }

  return {
    enterRow(row) {
      if (!has_rows) {
        if (load_rows.length === 0) queueMicrotask(settleLoad);

        load_rows.push(row);
        return;
      }

      if (options.animateChanges) openBatch().added.push(row);
    },

    leaveRow(node) {
      if (!options.animateChanges || !has_rows) return { duration: 0 };

      const current = openBatch();

      current.leaving.push(node);

      return () => {
        if (!isBatchAnimated(current)) return { duration: 0 };

        // A leaving row speeds up as it goes, so it keeps its own curve.
        return {
          duration: readMotionTiming(node, { duration: "base" }).duration,
          easing: (t) => t * t,
          css: (t, u) => `opacity: ${t}; transform: translateX(${-12 * u}px)`
        };
      };
    },

    observe(element) {
      tbody = element;
      table = element.closest("table");

      const observer = new MutationObserver((records) => {
        const removed = records.flatMap((record) =>
          Array.from(record.removedNodes).filter((node) => folding_rows.has(node))
        );

        if (removed.length === 0) return;

        for (const node of removed) folding_rows.delete(node);

        if (!prefersReducedMotion.current) glideRows(tops_before_removal, new Set());

        tops_before_removal = folding_rows.size > 0 ? readRowTops() : new Map();
      });

      observer.observe(element, { childList: true });

      return () => {
        observer.disconnect();
        cancelAnimationFrame(tracking_frame);
        tracking_frame = 0;
        stopEdge();
        tbody = null;
        table = null;
      };
    }
  };
}

/** @param {TableBodyMotion} motion */
export function setTableBodyMotion(motion) {
  setContext(BODY_MOTION_KEY, motion);
}

/** @returns {TableBodyMotion | undefined} */
export function getTableBodyMotion() {
  if (getContext(SKELETON_ROWS_KEY)) return undefined;

  return getContext(BODY_MOTION_KEY);
}

/** Loading rows hold a body's place without counting as its rows. */
export function setSkeletonRows() {
  setContext(SKELETON_ROWS_KEY, true);
}
