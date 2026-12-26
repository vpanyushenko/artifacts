const SCORE_CONSECUTIVE = 8;
const SCORE_WORD_BOUNDARY = 6;
const SCORE_FIRST_CHAR = 5;
const SCORE_CAMEL_CASE = 5;
const SCORE_MATCH = 1;
const PENALTY_GAP_START = -3;
const PENALTY_GAP_EXTEND = -1;

// A term found whole in the label outranks any scattered placement of its letters.
const SCORE_SUBSTRING = 100;
const SCORE_SUBSTRING_AT_WORD_START = 25;
const SCORE_WHOLE_WORD = 25;

const WORD_SEPARATORS = new Set([" ", "-", "_", "/", ".", ":"]);

/** @param {string} text @param {number} index */
function isWordStart(text, index) {
  return index === 0 || WORD_SEPARATORS.has(text[index - 1]);
}

/** @param {string} text @param {number} index */
function scorePositionBonus(text, index) {
  if (index === 0) return SCORE_FIRST_CHAR;
  if (WORD_SEPARATORS.has(text[index - 1])) return SCORE_WORD_BOUNDARY;

  const previous = text[index - 1];
  const current = text[index];

  if (previous >= "a" && previous <= "z" && current >= "A" && current <= "Z") {
    return SCORE_CAMEL_CASE;
  }

  return 0;
}

/**
 * The highest-scoring placement of the pattern's letters, in order, in the text, and where each
 * letter of it stands. Taking the first letters from the left instead gave "work" the "w" of "Show"
 * in "Show or hide the work now", and the gap to "k" sank it to no match.
 *
 * @param {string} pattern
 * @param {string} text
 * @returns {{ score: number; positions: number[] }} Score > 0 is a match; 0 or below, letters too
 *   scattered or missing. No positions when a letter is missing.
 */
function findBestPlacement(pattern, text) {
  const p = pattern.toLowerCase();
  const t = text.toLowerCase();

  if (p.length === 0) return { score: 1, positions: [] };
  if (p.length > t.length) return { score: 0, positions: [] };

  // Per text position, the best score of the pattern so far ending there, its run of consecutive
  // letters, and where the letter before it stood in that placement.
  let previous = new Array(t.length).fill(-Infinity);
  let previous_run = new Array(t.length).fill(0);
  /** @type {number[][]} */
  const letter_before = [];

  for (let pi = 0; pi < p.length; pi++) {
    const current = new Array(t.length).fill(-Infinity);
    const current_run = new Array(t.length).fill(0);
    const current_before = new Array(t.length).fill(-1);

    for (let ti = 0; ti < t.length; ti++) {
      if (t[ti] !== p[pi]) continue;

      const base = SCORE_MATCH + scorePositionBonus(text, ti);

      if (pi === 0) {
        current[ti] = base;
        continue;
      }

      for (let before = 0; before < ti; before++) {
        if (previous[before] === -Infinity) continue;

        let score = previous[before] + base;
        let run = 0;

        if (before === ti - 1) {
          run = previous_run[before] + 1;
          score += SCORE_CONSECUTIVE * run;
        } else {
          score += PENALTY_GAP_START + PENALTY_GAP_EXTEND * (ti - before - 2);
        }

        if (score > current[ti]) {
          current[ti] = score;
          current_run[ti] = run;
          current_before[ti] = before;
        }
      }
    }

    previous = current;
    previous_run = current_run;
    letter_before.push(current_before);
  }

  const best = Math.max(...previous);

  if (!Number.isFinite(best)) return { score: 0, positions: [] };

  const positions = [previous.indexOf(best)];

  for (let pi = p.length - 1; pi > 0; pi--) positions.unshift(letter_before[pi][positions[0]]);

  return { score: best, positions };
}

/**
 * @param {string} pattern
 * @param {string} text
 * @returns {number} Score (> 0 = match, 0 or below = letters too scattered or missing)
 */
function scoreBestPlacement(pattern, text) {
  return findBestPlacement(pattern, text).score;
}

/**
 * Where a term found whole in the label scores best, and that score: more when it starts a word,
 * more again when it is the whole word; a score of 0 when it is nowhere whole.
 *
 * @param {string} term
 * @param {string} label
 * @returns {{ score: number; at: number }}
 */
function findBestWholeTerm(term, label) {
  const pattern = term.toLowerCase();
  const lower = label.toLowerCase();
  let best = { score: 0, at: -1 };

  for (
    let index = lower.indexOf(pattern);
    index !== -1;
    index = lower.indexOf(pattern, index + 1)
  ) {
    const end = index + pattern.length;
    let score = SCORE_SUBSTRING + pattern.length;

    if (isWordStart(label, index)) {
      score += SCORE_SUBSTRING_AT_WORD_START;

      if (end === label.length || WORD_SEPARATORS.has(label[end])) score += SCORE_WHOLE_WORD;
    }

    if (score > best.score) best = { score, at: index };
  }

  return best;
}

/**
 * A term found whole in the label: more when it starts a word, more again when it is the whole
 * word; 0 when it is nowhere whole.
 *
 * @param {string} term
 * @param {string} label
 * @returns {number} Score (> 0 = match)
 */
function scoreWholeTerm(term, label) {
  return findBestWholeTerm(term, label).score;
}

/**
 * A word found as a whole word of the label, never inside a longer one: "add" finds Add member, not
 * Address. 0 when it is nowhere a whole word.
 *
 * @param {string} word
 * @param {string} label
 * @returns {number} Score (> 0 = match)
 */
function scoreWholeWord(word, label) {
  if (findWholeWord(word, label) === -1) return 0;

  return SCORE_SUBSTRING + word.length + SCORE_SUBSTRING_AT_WORD_START + SCORE_WHOLE_WORD;
}

/**
 * Where `word` first stands as a whole word of `label`, or -1.
 *
 * @param {string} word Lowercase.
 * @param {string} label
 */
function findWholeWord(word, label) {
  const lower = label.toLowerCase();

  for (let index = lower.indexOf(word); index !== -1; index = lower.indexOf(word, index + 1)) {
    const end = index + word.length;

    if (isWordStart(label, index) && (end === label.length || WORD_SEPARATORS.has(label[end]))) {
      return index;
    }
  }

  return -1;
}

/**
 * A term found whole in the label scores above any scattered placement, so an item is always found
 * first by its own words.
 *
 * @param {string} term
 * @param {string} label
 * @returns {number} Score (> 0 = match)
 */
function scoreTerm(term, label) {
  const whole = scoreWholeTerm(term, label);

  return whole > 0 ? whole : scoreBestPlacement(term, label);
}

/**
 * @template {string | number | { label: string }} T
 * @param {string} input
 * @param {T[]} options
 * @param {number} [_threshold]
 * @returns {T[]}
 */
export function fuzzyMatchAndSort(input, options, _threshold) {
  if (!input || !input.trim()) return options;

  const terms = input.trim().split(/\s+/);

  /** @type {{ option: (typeof options)[number]; score: number }[]} */
  const scored = [];

  for (const option of options) {
    const label = typeof option === "object" && option !== null ? option.label : `${option}`;
    let total = 0;
    let matched = true;

    for (const term of terms) {
      const s = scoreTerm(term, label);

      if (s <= 0) {
        matched = false;
        break;
      }

      total += s;
    }

    if (matched) scored.push({ option, score: total });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((item) => item.option);
}

/** @typedef {{ term: string; penalty: number }} TermForm */

/**
 * As fuzzyMatchAndSort, with each typed word also tried in the other forms `readTermForms` gives
 * it, such as its plural or a synonym. A form counts only as a whole word of the label, never by
 * scattered letters, and scores its penalty below what the word itself would, so an item that holds
 * the word as typed is listed first.
 *
 * @template {string | number | { label: string }} T
 * @param {string} input
 * @param {T[]} options
 * @param {(term: string) => TermForm[]} readTermForms
 * @returns {T[]}
 */
export function fuzzyMatchAndSortWithForms(input, options, readTermForms) {
  if (!input || !input.trim()) return options;

  const terms = input
    .trim()
    .split(/\s+/)
    .map((term) => ({ term, forms: readTermForms(term.toLowerCase()) }));

  /** @type {{ option: (typeof options)[number]; score: number }[]} */
  const scored = [];

  for (const option of options) {
    const label = typeof option === "object" && option !== null ? option.label : `${option}`;
    let total = 0;
    let matched = true;

    for (const { term, forms } of terms) {
      let best = scoreTerm(term, label);

      for (const form of forms) {
        const whole = scoreWholeWord(form.term, label);

        if (whole > 0) best = Math.max(best, whole - form.penalty);
      }

      if (best <= 0) {
        matched = false;
        break;
      }

      total += best;
    }

    if (matched) scored.push({ option, score: total });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((item) => item.option);
}

/**
 * Splits `label` into the parts `query` matched and the parts it did not, for showing matches in
 * bold. Each term is bolded where its score came from, as fuzzyMatchAndSortWithForms scores it:
 * where it stands whole, or the whole word one of its `readTermForms` (its plural, a synonym)
 * outscored that by, otherwise its letters in order. "runner" in Go to Runners bolds Runners, the
 * plural it ranked on. The label keeps its case.
 *
 * @param {string} label
 * @param {string} query
 * @param {(term: string) => TermForm[]} [readTermForms]
 * @returns {{ text: string; isMatch: boolean }[]}
 */
export function splitLabelByMatch(label, query, readTermForms) {
  /** @type {Set<number>} */
  const matched = new Set();

  for (const term of query.trim().toLowerCase().split(/\s+/).filter(Boolean)) {
    const whole = findBestWholeTerm(term, label);
    /** @type {{ at: number; length: number } | null} */
    let run = whole.score > 0 ? { at: whole.at, length: term.length } : null;
    let run_score = whole.score > 0 ? whole.score : scoreBestPlacement(term, label);

    for (const form of readTermForms?.(term) ?? []) {
      const at = findWholeWord(form.term, label);

      if (at < 0) continue;

      const score = scoreWholeWord(form.term, label) - form.penalty;

      if (score > run_score) {
        run = { at, length: form.term.length };
        run_score = score;
      }
    }

    if (run) {
      for (let index = run.at; index < run.at + run.length; index++) matched.add(index);

      continue;
    }

    // Its letters where the score came from, never the first of each from the left, which could
    // come from another word.
    for (const index of findBestPlacement(term, label).positions) matched.add(index);
  }

  /** @type {{ text: string; isMatch: boolean }[]} */
  const parts = [];

  for (let index = 0; index < label.length; index++) {
    const is_match = matched.has(index);
    const last = parts[parts.length - 1];

    if (last && last.isMatch === is_match) last.text += label[index];
    else parts.push({ text: label[index], isMatch: is_match });
  }

  return parts.length ? parts : [{ text: label, isMatch: false }];
}
