/**
 * Pure folding and placement for ChartCellGrid: timestamped rows become cells laid out by a row
 * dimension and a column dimension, optionally one grid per calendar month. ChartCalendar's three
 * views are layouts of this grid.
 *
 * A grid is one of two kinds, decided by its dimensions:
 *
 * - CYCLIC (every dimension is `weekday`, `hour`, a field, or null): the cells are every key
 *   combination (a week has all 168 weekday-hour cells) and each folds every instant with the same
 *   keys. Four Tuesdays at 2 PM land in one cell. A cell no instant reached is "no data".
 * - DATED (some dimension counts calendar periods: `week`, `day` or `month`): the grid enumerates one
 *   period of its unit (`hour` when an hour dimension is present, else `day`, `week`, `month`) from
 *   the first instant to the last, and positions each period by its own wall clock. A period inside
 *   that range with no value is "no data". The grid then completes the calendar frame its layout
 *   names: a month panel shows its whole month, and a `week` dimension opens its first week on
 *   `weekStart`. Those extra periods are padding (`isOutsideRange`), drawn as quiet gray days that
 *   were never requested, never as "no data". A layout that names neither, such as a week of hours,
 *   pads nothing: its range starts and ends at an instant, so the hours around it stay blank.
 *
 * The wall clock is the viewer's zone or UTC (`timezone`). Every position comes from a real instant
 * or a real calendar day, never a synthesized (day, hour) pair, so DST and fractional offsets fall
 * out of the clock: a spring-forward hour has no period and stays empty, a +05:30 zone keeps each
 * UTC-hour bucket at its :30 instant, and a fall-back night's repeated hour gets an overflow row
 * when the grid names dates (a `day` dimension), so both instants stay visible and clickable. In a
 * grid that does not name dates the two instants fold into the one hour they share on the viewer's
 * clock. Cell keys are positions, which a DST night never repeats.
 *
 * Day buckets stored at UTC midnight are calendar dates and belong on the UTC clock: placing them
 * on a behind-UTC local clock moves each onto the previous day (a Jun 3 bucket would read Jun 2).
 * ChartCalendar's year and month views pass `timezone: "utc"` in both of its timezone modes for
 * that reason; only its week view's hours follow the viewer's zone. The grid never guesses the
 * clock from the data.
 */

import { isBucketPending } from "./progress.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
// An hourly grid over two years is ~17.5K periods; past this the caller is drawing the wrong chart.
const MAX_PERIODS = 20_000;
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec"
];

/** @typedef {"weekday" | "hour" | "week" | "day" | "month"} CellGridTimeDimension */
/** @typedef {{ field: string; keys: string[] }} CellGridFieldDimension */
/** @typedef {CellGridTimeDimension | CellGridFieldDimension | null} CellGridDimension */
/** @typedef {"month" | null} CellGridPanelDimension */
/** @typedef {"hour" | "day" | "week" | "month"} CellGridPeriodUnit */
/** @typedef {{ x: Date; y: number | null; [field: string]: unknown }} CellGridRow */
/** @typedef {{ year: number; month: number; day: number; weekday: number; hour: number }} CellGridWallClock */

/**
 * One drawn cell. `start`/`end` are the period it covers in a dated grid (null in a cyclic grid,
 * whose cells gather instants from many periods). `value` is null when no value landed in the cell,
 * which is deliberately different from a cell whose values sum to 0. `isOutsideRange` marks
 * padding: a position of the calendar frame that lies outside the data's range.
 *
 * @typedef {{
 *   key: string;
 *   panel: number;
 *   row: number;
 *   column: number;
 *   rowKey: string | number | null;
 *   columnKey: string | number | null;
 *   start: Date | null;
 *   end: Date | null;
 *   isOutsideRange: boolean;
 *   periodCount: number;
 *   value: number | null;
 *   valueCount: number;
 * }} CellGridCell
 */

/** @typedef {{ index: number; text: string; detail: string }} CellGridAxisLabel */

/**
 * @typedef {{
 *   index: number;
 *   key: string;
 *   title: string;
 *   rowCount: number;
 *   columnCount: number;
 *   rowLabels: CellGridAxisLabel[];
 *   columnLabels: CellGridAxisLabel[];
 * }} CellGridPanel
 */

/**
 * @typedef {{
 *   cells: CellGridCell[];
 *   panels: CellGridPanel[];
 *   rows: CellGridDimension;
 *   columns: CellGridDimension;
 *   timezone: "local" | "utc";
 *   isDated: boolean;
 *   unit: CellGridPeriodUnit | null;
 *   maxValue: number;
 *   peak: CellGridCell | null;
 *   hasZero: boolean;
 *   hasEmpty: boolean;
 * }} CellGrid
 */

/**
 * @param {Date} date
 * @param {"local" | "utc"} timezone
 * @returns {CellGridWallClock}
 */
export function readWallClock(date, timezone) {
  if (timezone === "utc") {
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth(),
      day: date.getUTCDate(),
      weekday: date.getUTCDay(),
      hour: date.getUTCHours()
    };
  }

  return {
    year: date.getFullYear(),
    month: date.getMonth(),
    day: date.getDate(),
    weekday: date.getDay(),
    hour: date.getHours()
  };
}

/**
 * Days since the epoch of a wall-clock calendar date. Date arithmetic on this number never meets a
 * DST change, so "the n-th calendar day of the range" is exact in any zone.
 *
 * @param {{ year: number; month: number; day: number }} wall
 * @returns {number}
 */
function countWallDays(wall) {
  return Date.UTC(wall.year, wall.month, wall.day) / DAY_MS;
}

/**
 * @param {number} day_number @returns {{ year: number; month: number; day: number; weekday: number
 *   }}
 */
function readWallDay(day_number) {
  const date = new Date(day_number * DAY_MS);

  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth(),
    day: date.getUTCDate(),
    weekday: date.getUTCDay()
  };
}

/**
 * The instant a wall-clock calendar day starts on the chosen clock. Local construction lets the
 * engine resolve a DST day to its real length.
 *
 * @param {number} year @param {number} month @param {number} day @param {"local" | "utc"} timezone
 */
function startWallDay(year, month, day, timezone) {
  return timezone === "utc" ? new Date(Date.UTC(year, month, day)) : new Date(year, month, day);
}

/**
 * @param {number} weekday 0 (Sun) .. 6 (Sat)
 * @param {0 | 1} weekStart
 * @returns {number} Position of the weekday in a week that opens on `weekStart`.
 */
export function resolveWeekdayPosition(weekday, weekStart) {
  return (weekday - weekStart + 7) % 7;
}

/**
 * @param {number} hour 0..23
 * @returns {string} Axis tick: "12a", "3a", "12p", "9p".
 */
export function formatHourTick(hour) {
  if (hour === 0) return "12a";
  if (hour < 12) return `${hour}a`;
  if (hour === 12) return "12p";

  return `${hour - 12}p`;
}

/**
 * @param {number} hour 0..23
 * @returns {string} US 12-hour clock: "12 AM", "2 PM".
 */
export function formatHourLabel(hour) {
  const suffix = hour < 12 ? "AM" : "PM";
  const clock_hour = hour % 12 === 0 ? 12 : hour % 12;

  return `${clock_hour} ${suffix}`;
}

/**
 * @param {CellGridDimension | CellGridPanelDimension} dimension @returns {dimension is
 *   CellGridFieldDimension}
 */
export function isFieldDimension(dimension) {
  return typeof dimension === "object" && dimension !== null;
}

/** @param {CellGridDimension | CellGridPanelDimension} dimension */
function isDatedDimension(dimension) {
  return dimension === "week" || dimension === "day" || dimension === "month";
}

/**
 * The period one cell of a dated grid covers: the finest unit its dimensions name.
 *
 * @param {CellGridDimension[]} dimensions
 * @returns {CellGridPeriodUnit}
 */
function resolvePeriodUnit(dimensions) {
  if (dimensions.includes("hour")) return "hour";
  if (dimensions.includes("weekday") || dimensions.includes("day")) return "day";
  if (dimensions.includes("week")) return "week";

  return "month";
}

/**
 * Intensity of a cell against the grid's largest value: one base color at 10% to 100% opacity.
 * Returns 0 for a zero (or negative) cell, drawn in the gray track style, and null for an empty
 * one. The maximum is not floored at 1, so a fraction metric still spans the whole scale.
 *
 * @param {number | null} value
 * @param {number} maxValue
 * @returns {number | null}
 */
export function resolveCellGridIntensity(value, maxValue) {
  if (value === null) return null;
  if (value <= 0 || maxValue <= 0) return 0;

  return 0.1 + (value / maxValue) * 0.9;
}

/**
 * The So far state of a dated cell: its period has started and ends after the earlier of the clock
 * and `incompleteFrom`. A cyclic cell (no period) and a padded cell are never pending.
 *
 * @param {{
 *   cell: CellGridCell;
 *   currentTime: Date;
 *   incompleteFrom?: Date;
 *   pendingRanges?: { start: Date; end: Date }[];
 * }} options
 * @returns {boolean}
 */
export function isCellGridCellPending({ cell, currentTime, incompleteFrom, pendingRanges }) {
  if (cell.isOutsideRange || !cell.start || !cell.end) return false;

  return isBucketPending({
    start: cell.start,
    end: cell.end,
    currentTime,
    incompleteFrom,
    pendingRanges
  });
}

/**
 * The instants at which a cell's So far state can change: the starts and ends of the dated cells in
 * range, sorted and unique. A clock scheduled on them updates when a local day, a month or an
 * offset hour really ends, which a UTC bucket boundary does not.
 *
 * @param {CellGrid} grid
 * @returns {Date[]}
 */
export function listCellGridBoundaries(grid) {
  /** @type {Set<number>} */
  const instants = new Set();

  for (const cell of grid.cells) {
    if (cell.isOutsideRange || !cell.start || !cell.end) continue;

    instants.add(cell.start.getTime());
    instants.add(cell.end.getTime());
  }

  return [...instants].sort((a, b) => a - b).map((ms) => new Date(ms));
}

/**
 * The series a clicked cell belongs to: its own row or column key when that dimension reads the `z`
 * field (every series has its own row), otherwise the series the grid draws.
 *
 * @param {{
 *   cell: CellGridCell;
 *   rows: CellGridDimension;
 *   columns: CellGridDimension;
 *   selectedSeries: string;
 * }} options
 * @returns {string}
 */
export function resolveCellGridCellSeries({ cell, rows, columns, selectedSeries }) {
  if (isFieldDimension(rows) && rows.field === "z") return String(cell.rowKey ?? "");
  if (isFieldDimension(columns) && columns.field === "z") return String(cell.columnKey ?? "");

  return selectedSeries;
}

/** @param {unknown} value @returns {value is number} */
function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * @param {CellGridFieldDimension} dimension
 * @param {CellGridRow} row
 * @returns {number} Index of the row's key in the dimension, or -1 when the key is not listed.
 */
function resolveFieldPosition(dimension, row) {
  return dimension.keys.indexOf(String(row[dimension.field] ?? ""));
}

/**
 * @param {CellGridDimension} dimension
 * @param {0 | 1} weekStart
 * @returns {(string | number | null)[]} Keys of a cyclic dimension in display order.
 */
function listCyclicKeys(dimension, weekStart) {
  if (dimension === "weekday")
    return Array.from({ length: 7 }, (_, index) => (index + weekStart) % 7);
  if (dimension === "hour") return Array.from({ length: 24 }, (_, index) => index);
  if (isFieldDimension(dimension)) return dimension.keys;

  return [null];
}

/**
 * @param {CellGridDimension} dimension
 * @param {CellGridRow} row
 * @param {CellGridWallClock} wall
 * @param {0 | 1} weekStart
 */
function resolveCyclicPosition(dimension, row, wall, weekStart) {
  if (dimension === "weekday") return resolveWeekdayPosition(wall.weekday, weekStart);
  if (dimension === "hour") return wall.hour;
  if (isFieldDimension(dimension)) return resolveFieldPosition(dimension, row);

  return 0;
}

/**
 * Labels for a cyclic axis. A folded axis (null) beside an hour or weekday axis names what it
 * folded, so a one-row grid reads "All days" or "All hours".
 *
 * @param {CellGridDimension} dimension
 * @param {CellGridDimension} other
 * @param {0 | 1} weekStart
 * @returns {CellGridAxisLabel[]}
 */
function labelCyclicAxis(dimension, other, weekStart) {
  if (dimension === "weekday") {
    return listCyclicKeys(dimension, weekStart).map((weekday, index) => ({
      index,
      text: WEEKDAY_LABELS[Number(weekday)],
      detail: ""
    }));
  }

  if (dimension === "hour") {
    return Array.from({ length: 24 }, (_, hour) => ({
      index: hour,
      text: formatHourTick(hour),
      detail: ""
    }));
  }

  if (isFieldDimension(dimension)) {
    return dimension.keys.map((key, index) => ({ index, text: key, detail: "" }));
  }

  if (other === "hour") return [{ index: 0, text: "All days", detail: "" }];
  if (other === "weekday") return [{ index: 0, text: "All hours", detail: "" }];

  return [];
}

/**
 * @param {{
 *   count: number;
 *   base: Omit<CellGridCell, "value" | "valueCount" | "periodCount">;
 * }[]} drafts
 * @param {number[]} sums
 * @param {number[]} value_counts
 * @param {"sum" | "mean"} reduce
 */
function finishCells(drafts, sums, value_counts, reduce) {
  /** @type {CellGridCell[]} */
  const cells = [];
  let max_value = 0;
  /** @type {CellGridCell | null} */
  let peak = null;
  let has_zero = false;
  let has_empty = false;

  for (let index = 0; index < drafts.length; index++) {
    const value_count = value_counts[index];
    let value = null;

    if (value_count > 0) value = reduce === "mean" ? sums[index] / value_count : sums[index];

    /** @type {CellGridCell} */
    const cell = {
      ...drafts[index].base,
      periodCount: drafts[index].count,
      value,
      valueCount: value_count
    };

    cells.push(cell);

    if (cell.isOutsideRange) continue;
    if (value === null) has_empty = true;
    else if (value <= 0) has_zero = true;
    else if (value > max_value) {
      max_value = value;
      peak = cell;
    }
  }

  return { cells, maxValue: max_value, peak, hasZero: has_zero, hasEmpty: has_empty };
}

/**
 * @param {{
 *   data: CellGridRow[];
 *   rows: CellGridDimension;
 *   columns: CellGridDimension;
 *   timezone: "local" | "utc";
 *   weekStart: 0 | 1;
 *   reduce: "sum" | "mean";
 * }} options
 * @returns {CellGrid}
 */
function buildCyclicCellGrid({ data, rows, columns, timezone, weekStart, reduce }) {
  const row_keys = listCyclicKeys(rows, weekStart);
  const column_keys = listCyclicKeys(columns, weekStart);
  const drafts = [];

  for (let row = 0; row < row_keys.length; row++) {
    for (let column = 0; column < column_keys.length; column++) {
      drafts.push({
        count: 0,
        base: {
          key: `0:${row}:${column}`,
          panel: 0,
          row,
          column,
          rowKey: row_keys[row],
          columnKey: column_keys[column],
          start: null,
          end: null,
          isOutsideRange: false
        }
      });
    }
  }

  const sums = new Array(drafts.length).fill(0);
  const value_counts = new Array(drafts.length).fill(0);

  for (const datum of data) {
    if (!isFiniteNumber(datum.y)) continue;

    const wall = readWallClock(datum.x, timezone);
    const row = resolveCyclicPosition(rows, datum, wall, weekStart);
    const column = resolveCyclicPosition(columns, datum, wall, weekStart);

    if (row < 0 || column < 0) continue;

    const index = row * column_keys.length + column;

    sums[index] += datum.y;
    value_counts[index] += 1;
  }

  return {
    ...finishCells(drafts, sums, value_counts, reduce),
    panels: [
      {
        index: 0,
        key: "all",
        title: "",
        rowCount: row_keys.length,
        columnCount: column_keys.length,
        rowLabels: labelCyclicAxis(rows, columns, weekStart),
        columnLabels: labelCyclicAxis(columns, null, weekStart)
      }
    ],
    rows,
    columns,
    timezone,
    isDated: false,
    unit: null
  };
}

/**
 * The span a dated grid draws, `start_ms` inclusive to `end_ms` exclusive: the data's own range,
 * widened to the calendar frame the layout names. A month panel spans its whole months; a `week`
 * dimension opens on the week start before the first instant and ends with the data, as a calendar
 * does not draw the rest of the current week.
 *
 * @param {{
 *   first_ms: number;
 *   last_ms: number;
 *   rows: CellGridDimension;
 *   columns: CellGridDimension;
 *   panels: CellGridPanelDimension;
 *   timezone: "local" | "utc";
 *   weekStart: 0 | 1;
 * }} options
 * @returns {{ start_ms: number; end_ms: number }}
 */
function resolveDatedFrame({ first_ms, last_ms, rows, columns, panels, timezone, weekStart }) {
  const first = readWallClock(new Date(first_ms), timezone);

  if (panels === "month") {
    const last = readWallClock(new Date(last_ms), timezone);

    return {
      start_ms: startWallDay(first.year, first.month, 1, timezone).getTime(),
      end_ms: startWallDay(last.year, last.month + 1, 1, timezone).getTime()
    };
  }

  if (rows === "week" || columns === "week") {
    const opening_day = first.day - resolveWeekdayPosition(first.weekday, weekStart);

    return {
      start_ms: startWallDay(first.year, first.month, opening_day, timezone).getTime(),
      end_ms: last_ms + 1
    };
  }

  return { start_ms: first_ms, end_ms: last_ms + 1 };
}

/**
 * Consecutive periods of `unit` covering the frame, each marked outside when the data's range
 * (`first_ms` through `last_ms`) does not reach it. Hour periods step 60 minutes of real time from
 * the first instant, so an hourly bucket keeps its own instant in a fractional-offset zone and a
 * spring-forward hour simply has no period. Day, week and month periods step calendar units on the
 * chosen clock, so a 23- or 25-hour local day is one period.
 *
 * @param {{
 *   first_ms: number;
 *   last_ms: number;
 *   frame: { start_ms: number; end_ms: number };
 *   unit: CellGridPeriodUnit;
 *   timezone: "local" | "utc";
 *   weekStart: 0 | 1;
 * }} options
 * @returns {{ start: Date; end: Date; is_outside_range: boolean }[]}
 */
function listPeriods({ first_ms, last_ms, frame, unit, timezone, weekStart }) {
  /** @type {{ start: Date; end: Date; is_outside_range: boolean }[]} */
  const periods = [];

  if (unit === "hour") {
    // Padding hours stay on the first instant's minute, so the frame never gains a sliver period.
    const leading_hours = Math.floor((first_ms - frame.start_ms) / HOUR_MS);

    for (
      let ms = first_ms - leading_hours * HOUR_MS;
      ms < frame.end_ms && periods.length < MAX_PERIODS;
      ms += HOUR_MS
    ) {
      periods.push({
        start: new Date(ms),
        end: new Date(ms + HOUR_MS),
        is_outside_range: ms < first_ms || ms > last_ms
      });
    }

    return periods;
  }

  // Month and day run past their range on purpose: the Date constructor carries the overflow.
  const first = readWallClock(new Date(frame.start_ms), timezone);
  const year = first.year;
  let month = first.month;
  let day = unit === "month" ? 1 : first.day;

  if (unit === "week") day -= resolveWeekdayPosition(first.weekday, weekStart);

  let start = startWallDay(year, month, day, timezone);

  while (start.getTime() < frame.end_ms && periods.length < MAX_PERIODS) {
    if (unit === "month") month += 1;
    else day += unit === "week" ? 7 : 1;

    const end = startWallDay(year, month, day, timezone);

    periods.push({
      start,
      end,
      is_outside_range: end.getTime() <= first_ms || start.getTime() > last_ms
    });

    start = end;
  }

  return periods;
}

/**
 * The key a dated cell reports for a dimension: the real weekday or hour of its period (positions
 * rotate with `weekStart`, and an overflow row sits past 23), otherwise its position.
 *
 * @param {CellGridDimension} dimension
 * @param {CellGridWallClock} wall
 * @param {number} position
 */
function resolveDatedKey(dimension, wall, position) {
  if (dimension === "weekday") return wall.weekday;
  if (dimension === "hour") return wall.hour;

  return position;
}

/**
 * @param {{
 *   data: CellGridRow[];
 *   rows: CellGridDimension;
 *   columns: CellGridDimension;
 *   panels: CellGridPanelDimension;
 *   timezone: "local" | "utc";
 *   weekStart: 0 | 1;
 *   reduce: "sum" | "mean";
 * }} options
 * @returns {CellGrid}
 */
function buildDatedCellGrid({ data, rows, columns, panels, timezone, weekStart, reduce }) {
  let first_ms = Infinity;
  let last_ms = -Infinity;

  // Rows with a null value still mark the range: a requested bucket that measured nothing is
  // "no data" inside the grid, not padding outside it.
  for (const datum of data) {
    const ms = datum.x.getTime();

    if (ms < first_ms) first_ms = ms;
    if (ms > last_ms) last_ms = ms;
  }

  const unit = resolvePeriodUnit([rows, columns]);
  /** @type {ReturnType<typeof listPeriods>} */
  let periods = [];

  if (Number.isFinite(first_ms)) {
    const frame = resolveDatedFrame({
      first_ms,
      last_ms,
      rows,
      columns,
      panels,
      timezone,
      weekStart
    });

    periods = listPeriods({ first_ms, last_ms, frame, unit, timezone, weekStart });
  }

  const row_field_keys = isFieldDimension(rows) ? rows.keys : [null];
  const column_field_keys = isFieldDimension(columns) ? columns.keys : [null];
  const has_day = rows === "day" || columns === "day";

  /**
   * @type {{
   *   index: number;
   *   key: string;
   *   title: string;
   *   day_number: number;
   *   weekday_offset: number;
   *   year: number;
   *   month: number;
   *   max_row: number;
   *   max_column: number;
   * }[]}
   */
  const panel_list = [];
  /** @type {Map<string, (typeof panel_list)[number]>} */
  const panel_by_key = new Map();

  /** @param {CellGridWallClock} wall */
  function resolvePanel(wall) {
    const key = panels === "month" ? `${wall.year}-${wall.month}` : "all";
    let panel = panel_by_key.get(key);

    if (panel) return panel;

    // An ungrouped grid starts on the first period's calendar day; a month grid on the 1st.
    const opening = panels === "month" ? { year: wall.year, month: wall.month, day: 1 } : wall;
    const day_number = countWallDays(opening);

    panel = {
      index: panel_list.length,
      key,
      title: panels === "month" ? `${MONTH_LABELS[wall.month]} ${wall.year}` : "",
      day_number,
      weekday_offset: resolveWeekdayPosition(readWallDay(day_number).weekday, weekStart),
      year: opening.year,
      month: opening.month,
      max_row: 0,
      max_column: 0
    };

    panel_by_key.set(key, panel);
    panel_list.push(panel);
    return panel;
  }

  /**
   * @param {CellGridDimension} dimension
   * @param {CellGridWallClock} wall
   * @param {(typeof panel_list)[number]} panel
   */
  function resolveDatedPosition(dimension, wall, panel) {
    const day_index = countWallDays(wall) - panel.day_number;

    if (dimension === "weekday") return resolveWeekdayPosition(wall.weekday, weekStart);
    if (dimension === "hour") return wall.hour;
    if (dimension === "day") return day_index;
    if (dimension === "week") return Math.floor((day_index + panel.weekday_offset) / 7);
    if (dimension === "month") return (wall.year - panel.year) * 12 + wall.month - panel.month;

    return 0;
  }

  /**
   * @type {{
   *   count: number;
   *   base: Omit<CellGridCell, "value" | "valueCount" | "periodCount">;
   * }[]}
   */
  const drafts = [];
  /** @type {Map<string, number>} position Key -> draft index */
  const draft_by_position = new Map();
  /** @type {number[][]} period Index -> draft index per field combination */
  const period_drafts = [];

  for (const period of periods) {
    const wall = readWallClock(period.start, timezone);
    const panel = resolvePanel(wall);
    const row_position = resolveDatedPosition(rows, wall, panel);
    const column_position = resolveDatedPosition(columns, wall, panel);
    /** @type {number[]} */
    const combination_drafts = [];

    for (let row_field = 0; row_field < row_field_keys.length; row_field++) {
      for (let column_field = 0; column_field < column_field_keys.length; column_field++) {
        let row = isFieldDimension(rows) ? row_field : row_position;
        let column = isFieldDimension(columns) ? column_field : column_position;
        let draft_index = draft_by_position.get(`${panel.index}:${row}:${column}`);

        // Positions in a grid that names dates and hours identify one wall-clock hour of one date,
        // so a second period there is the fall-back night's repeated hour: it takes the first free
        // overflow slot past hour 23 in its own column (or row) instead of merging.
        if (draft_index !== undefined && has_day && unit === "hour") {
          let overflow = 24;

          while (
            draft_by_position.has(
              rows === "hour"
                ? `${panel.index}:${overflow}:${column}`
                : `${panel.index}:${row}:${overflow}`
            )
          ) {
            overflow++;
          }

          if (rows === "hour") row = overflow;
          else column = overflow;

          draft_index = undefined;
        }

        if (draft_index === undefined) {
          draft_index = drafts.length;

          const key = `${panel.index}:${row}:${column}`;

          draft_by_position.set(key, draft_index);
          drafts.push({
            count: 1,
            base: {
              key,
              panel: panel.index,
              row,
              column,
              rowKey: isFieldDimension(rows)
                ? rows.keys[row_field]
                : resolveDatedKey(rows, wall, row),
              columnKey: isFieldDimension(columns)
                ? columns.keys[column_field]
                : resolveDatedKey(columns, wall, column),
              start: period.start,
              end: period.end,
              isOutsideRange: period.is_outside_range
            }
          });

          if (row > panel.max_row) panel.max_row = row;
          if (column > panel.max_column) panel.max_column = column;
        } else {
          // Several periods share a position only when the dimensions do not name the unit's
          // period (a weekday-by-hour grid per month). The cell then has no single range, and it
          // is padding only when every one of its periods is.
          const draft = drafts[draft_index];

          draft.count += 1;
          draft.base.start = null;
          draft.base.end = null;
          draft.base.isOutsideRange = draft.base.isOutsideRange && period.is_outside_range;
        }

        combination_drafts.push(draft_index);
      }
    }

    period_drafts.push(combination_drafts);
  }

  const sums = new Array(drafts.length).fill(0);
  const value_counts = new Array(drafts.length).fill(0);
  const first_wall = periods.length ? readWallClock(periods[0].start, timezone) : null;

  for (const datum of data) {
    if (!isFiniteNumber(datum.y) || !first_wall) continue;

    const period_index = locatePeriod(datum.x, first_wall);

    if (period_index < 0 || period_index >= period_drafts.length) continue;

    let row_field = 0;
    let column_field = 0;

    if (isFieldDimension(rows)) row_field = resolveFieldPosition(rows, datum);
    if (isFieldDimension(columns)) column_field = resolveFieldPosition(columns, datum);
    if (row_field < 0 || column_field < 0) continue;

    const draft_index =
      period_drafts[period_index][row_field * column_field_keys.length + column_field];

    sums[draft_index] += datum.y;
    value_counts[draft_index] += 1;
  }

  /**
   * @param {Date} date
   * @param {CellGridWallClock} first
   */
  function locatePeriod(date, first) {
    if (unit === "hour") return Math.floor((date.getTime() - periods[0].start.getTime()) / HOUR_MS);

    const wall = readWallClock(date, timezone);

    if (unit === "month") return (wall.year - first.year) * 12 + wall.month - first.month;

    const day_index = countWallDays(wall) - countWallDays(first);

    return unit === "week" ? Math.floor(day_index / 7) : day_index;
  }

  /**
   * @param {CellGridDimension} dimension
   * @param {CellGridDimension} other
   * @param {(typeof panel_list)[number]} panel
   * @param {number} count
   * @param {"row" | "column"} axis
   * @returns {CellGridAxisLabel[]}
   */
  function labelDatedAxis(dimension, other, panel, count, axis) {
    if (dimension === "day") {
      return Array.from({ length: count }, (_, index) => {
        const day = readWallDay(panel.day_number + index);

        return { index, text: WEEKDAY_LABELS[day.weekday], detail: `${day.month + 1}/${day.day}` };
      });
    }

    if (dimension === "week") {
      // Month view rows (weeks of one month) carry no labels, as on a printed calendar.
      if (axis === "row") return [];

      /** @type {CellGridAxisLabel[]} */
      const labels = [];
      let last_month = -1;

      for (let index = 0; index < count; index++) {
        const week_start = readWallDay(panel.day_number - panel.weekday_offset + index * 7);

        if (week_start.month === last_month) continue;

        labels.push({ index, text: MONTH_LABELS[week_start.month], detail: "" });
        last_month = week_start.month;
      }

      return labels;
    }

    if (dimension === "month") {
      return Array.from({ length: count }, (_, index) => ({
        index,
        text: MONTH_LABELS[(panel.month + index) % 12],
        detail: ""
      }));
    }

    if (dimension === null) return [];

    return labelCyclicAxis(dimension, other, weekStart).filter((label) => label.index < count);
  }

  /**
   * @param {CellGridDimension} dimension
   * @param {number} max_position
   */
  function countPositions(dimension, max_position) {
    if (dimension === "weekday") return Math.max(7, max_position + 1);
    if (dimension === "hour") return Math.max(24, max_position + 1);
    if (isFieldDimension(dimension)) return dimension.keys.length;

    return max_position + 1;
  }

  return {
    ...finishCells(drafts, sums, value_counts, reduce),
    panels: panel_list.map((panel) => {
      const row_count = countPositions(rows, panel.max_row);
      const column_count = countPositions(columns, panel.max_column);

      return {
        index: panel.index,
        key: panel.key,
        title: panel.title,
        rowCount: row_count,
        columnCount: column_count,
        rowLabels: labelDatedAxis(rows, columns, panel, row_count, "row"),
        columnLabels: labelDatedAxis(columns, rows, panel, column_count, "column")
      };
    }),
    rows,
    columns,
    timezone,
    isDated: true,
    unit
  };
}

/**
 * Folds timestamped rows into a cell grid. See the module comment for the cyclic and dated kinds. A
 * row whose `y` is null contributes no value (a gap), exactly as ChartCalendar treats it, but in a
 * dated grid it still marks its period as part of the range.
 *
 * @param {{
 *   data: CellGridRow[];
 *   rows: CellGridDimension;
 *   columns: CellGridDimension;
 *   panels?: CellGridPanelDimension;
 *   timezone: "local" | "utc";
 *   weekStart: 0 | 1;
 *   reduce: "sum" | "mean";
 * }} options
 * @returns {CellGrid}
 */
export function buildCellGrid({ data, rows, columns, panels = null, timezone, weekStart, reduce }) {
  const is_dated = [rows, columns, panels].some(isDatedDimension);

  if (is_dated) {
    return buildDatedCellGrid({ data, rows, columns, panels, timezone, weekStart, reduce });
  }

  return buildCyclicCellGrid({ data, rows, columns, timezone, weekStart, reduce });
}

/**
 * @param {Date} start
 * @param {CellGridPeriodUnit} unit
 * @param {"local" | "utc"} timezone
 * @returns {string} The period a dated cell covers, in ChartCalendar's tooltip style.
 */
function formatPeriod(start, unit, timezone) {
  const zone = timezone === "utc" ? { timeZone: "UTC" } : {};

  if (unit === "hour") {
    return start.toLocaleString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      ...zone
    });
  }

  if (unit === "day") {
    return start.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      ...zone
    });
  }

  if (unit === "week") {
    return `Week of ${start.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", ...zone })}`;
  }

  return start.toLocaleDateString("en-US", { month: "long", year: "numeric", ...zone });
}

/**
 * @param {CellGridDimension} dimension
 * @param {string | number | null} key
 * @returns {string}
 */
function formatDimensionKey(dimension, key) {
  if (key === null) return "";
  if (dimension === "weekday") return WEEKDAY_LABELS[Number(key)];
  if (dimension === "hour") return formatHourLabel(Number(key));

  return String(key);
}

/**
 * The short name of a cell for its tooltip, aria label and the peak readout: the period it covers
 * in a dated grid ("Tue, Oct 6, 2:00 PM"), otherwise its keys ("Tue 2 PM", "2 PM, all days", "Tue,
 * all hours", "fetch 2 PM").
 *
 * @param {CellGridCell} cell
 * @param {CellGrid} grid
 * @returns {string}
 */
export function formatCellGridLabel(cell, grid) {
  if (grid.isDated && grid.unit && cell.start && cell.periodCount === 1) {
    return formatPeriod(cell.start, grid.unit, grid.timezone);
  }

  const parts = [
    grid.panels[cell.panel]?.title ?? "",
    formatDimensionKey(grid.rows, cell.rowKey),
    formatDimensionKey(grid.columns, cell.columnKey)
  ].filter((part) => part !== "");

  const label = parts.join(" ") || "All";

  if (grid.isDated) return label;

  const dimensions = [grid.rows, grid.columns];

  if (dimensions.includes("hour") && !dimensions.includes("weekday")) return `${label}, all days`;
  if (dimensions.includes("weekday") && !dimensions.includes("hour")) return `${label}, all hours`;

  return label;
}
