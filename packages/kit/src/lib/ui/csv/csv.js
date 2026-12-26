/**
 * A CSV file read as RFC 4180 describes it. Records end at a line break (CRLF, LF or a lone CR) and
 * fields at the delimiter; a field in double quotes holds delimiters, line breaks and a quote
 * written twice (""). A byte order mark at the start is dropped, a line with nothing on it is no
 * record, and the line break that ends the file ends the last record. A quote inside a field that
 * did not open with one is kept as written, as spreadsheets write them.
 *
 * @typedef {"," | ";" | "\t"} CsvDelimiter
 *
 * @typedef {{ line: number; reason: "unclosed_quote" | "text_after_quote" }} CsvError
 *
 * @typedef {{
 *   rows: string[][];
 *   record_count: number;
 *   delimiter: CsvDelimiter;
 *   error: CsvError | null;
 * }} CsvTable
 */

/** @type {CsvDelimiter[]} */
const CSV_DELIMITERS = [",", ";", "\t"];
// How much of a file the delimiter is guessed from, and how many of its records.
const DELIMITER_SAMPLE_LENGTH = 65_536;
const DELIMITER_SAMPLE_RECORDS = 20;
const NUMBER_PATTERN =
  /^[-+]?[$€£¥]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:[eE][-+]?\d+)?\s?%?$/;

// A number as a spreadsheet in much of Europe writes it, which also splits fields with semicolons
// or tabs: thousands by dots and decimals by a comma, such as 18.230,50 or 2,1 %.
const DECIMAL_COMMA_NUMBER_PATTERN =
  /^[-+]?[$€£¥]?(?:(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?|,\d+)\s?%?$/;

/**
 * The file's records, each a list of its fields: all of them counted, the first `limit` kept. The
 * delimiter is the one given, or the one the file's first records split most evenly by. A quoted
 * field left open, or text after a quoted field's closing quote, stops the reading with the line it
 * is on.
 *
 * @param {string} text
 * @param {{ delimiter?: CsvDelimiter; limit?: number }} [options]
 * @returns {CsvTable}
 */
export function parseCsv(text, { delimiter, limit = Infinity } = {}) {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const resolved = delimiter ?? detectCsvDelimiter(source);

  return { ...readRecords(source, resolved, limit), delimiter: resolved };
}

/**
 * The delimiter a file's first records split most evenly by: the one that gives every record the
 * same number of fields, the most of them; else the one that gives most fields on the whole; a
 * comma for a file of one column.
 *
 * @param {string} text
 * @returns {CsvDelimiter}
 */
export function detectCsvDelimiter(text) {
  const is_cut = text.length > DELIMITER_SAMPLE_LENGTH;
  const sample = is_cut ? text.slice(0, DELIMITER_SAMPLE_LENGTH) : text;
  let best = { delimiter: CSV_DELIMITERS[0], score: 0 };

  for (const delimiter of CSV_DELIMITERS) {
    const { rows } = readRecords(sample, delimiter, DELIMITER_SAMPLE_RECORDS);
    // A sample cut short may end inside its last record.
    const records = is_cut && rows.length > 1 ? rows.slice(0, -1) : rows;
    const counts = records.map((record) => record.length);
    const first = counts[0] ?? 0;

    if (first < 2 && counts.every((count) => count < 2)) continue;

    const is_even = counts.every((count) => count === first);
    const total = counts.reduce((sum, count) => sum + count, 0);
    const score = is_even ? 1_000_000 + first : total;

    if (score > best.score) best = { delimiter, score };
  }

  return best.delimiter;
}

/**
 * Whether a field reads as a number: digits with an optional sign, currency mark, thousands commas,
 * decimals, exponent or percent sign, such as -12, 1,240.50, $19.99, 4.2e3 or 85%. In a file split
 * by semicolons or tabs, a decimal comma too, such as 18.230,50.
 *
 * @param {string} value
 * @param {CsvDelimiter} [delimiter]
 */
export function isCsvNumber(value, delimiter = ",") {
  const trimmed = value.trim();

  if (NUMBER_PATTERN.test(trimmed)) return true;

  return delimiter !== "," && DECIMAL_COMMA_NUMBER_PATTERN.test(trimmed);
}

/**
 * Each column's alignment: right for one whose fields are all numbers, empty ones aside, and left
 * otherwise, as is a column with no field at all.
 *
 * @param {string[][]} rows
 * @param {number} column_count
 * @param {CsvDelimiter} [delimiter]
 * @returns {("left" | "right")[]}
 */
export function readCsvColumnAligns(rows, column_count, delimiter = ",") {
  return Array.from({ length: column_count }, (_, column) => {
    const values = rows.map((row) => row[column] ?? "").filter((value) => value.trim() !== "");

    return values.length > 0 && values.every((value) => isCsvNumber(value, delimiter))
      ? "right"
      : "left";
  });
}

/**
 * @param {string} source
 * @param {CsvDelimiter} delimiter
 * @param {number} limit
 * @returns {{ rows: string[][]; record_count: number; error: CsvError | null }}
 */
function readRecords(source, delimiter, limit) {
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let record = [];
  let record_count = 0;
  let field = "";
  // Inside a quoted field; past its closing quote; anything at all on the record yet.
  let is_quoted = false;
  let was_quoted = false;
  let has_content = false;
  let line = 1;
  let quote_line = 1;

  function endField() {
    record.push(field);
    field = "";
    was_quoted = false;
  }

  function endRecord() {
    endField();

    if (has_content) {
      record_count += 1;

      if (rows.length < limit) rows.push(record);
    }

    record = [];
    has_content = false;
  }

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (is_quoted) {
      if (char === '"' && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        is_quoted = false;
        was_quoted = true;
      } else {
        if (char === "\n" || (char === "\r" && source[index + 1] !== "\n")) line += 1;

        field += char;
      }

      continue;
    }

    const is_break = char === "\n" || char === "\r";

    if (was_quoted && char !== delimiter && !is_break) {
      return { rows, record_count, error: { line, reason: "text_after_quote" } };
    }

    if (char === '"' && field === "" && !was_quoted) {
      is_quoted = true;
      has_content = true;
      quote_line = line;
    } else if (char === delimiter) {
      endField();
      has_content = true;
    } else if (is_break) {
      endRecord();

      if (char === "\r" && source[index + 1] === "\n") index += 1;

      line += 1;
    } else {
      field += char;
      has_content = true;
    }
  }

  if (is_quoted)
    return { rows, record_count, error: { line: quote_line, reason: "unclosed_quote" } };

  endRecord();

  return { rows, record_count, error: null };
}
