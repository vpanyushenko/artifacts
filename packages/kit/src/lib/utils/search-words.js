/**
 * Words a search treats as the same, Kit's own: each group's words find each other, so typing
 * settings finds Preferences. Single words; the plural or singular of each counts too. An app adds
 * groups of its own, such as CommandPalette's `synonyms`.
 *
 * @type {readonly (readonly string[])[]}
 */
export const SEARCH_SYNONYMS = Object.freeze([
  ["settings", "preferences", "options", "configuration"],
  ["account", "profile"],
  ["team", "workspace", "organization"],
  ["member", "user", "people"],
  ["delete", "remove", "trash"],
  ["new", "create", "add"],
  ["edit", "change"],
  ["search", "find"],
  ["help", "support", "docs", "documentation"],
  ["billing", "payments"],
  ["appearance", "theme"],
  ["shortcuts", "hotkeys", "keybindings"],
  ["export", "download"],
  ["import", "upload"],
  ["home", "dashboard"]
]);

// Below the word as typed: a plural a little, a synonym more, so an item holding the very word is
// listed first, then its plural, then its synonyms.
const PLURAL_PENALTY = 10;
const SYNONYM_PENALTY = 40;

/**
 * A word with its singular or plural by the common English rules: memory and memories, process and
 * processes, key and keys. A word ending in one s is read as a plural and gets its singular only.
 *
 * @param {string} word Lowercase.
 * @returns {string[]}
 */
export function readWordForms(word) {
  const forms = new Set([word]);

  if (word.length < 3) return [...forms];

  if (/[^s]s$/.test(word)) {
    if (/[^aeiou]ies$/.test(word)) forms.add(`${word.slice(0, -3)}y`);
    else if (/(ss|x|z|ch|sh)es$/.test(word)) forms.add(word.slice(0, -2));
    else forms.add(word.slice(0, -1));
  } else if (/[^aeiou]y$/.test(word)) {
    forms.add(`${word.slice(0, -1)}ies`);
  } else if (/(s|x|z|ch|sh)$/.test(word)) {
    forms.add(`${word}es`);
  } else {
    forms.add(`${word}s`);
  }

  return [...forms];
}

/**
 * What else a typed word is searched as: its plural or singular, and every form of its synonyms in
 * `groups`, each with how far below the word itself it ranks.
 *
 * @param {readonly (readonly string[])[]} groups
 * @returns {(term: string) => import("./fuzzy.js").TermForm[]}
 */
export function createSearchTermForms(groups) {
  /** @type {Map<string, Set<string>>} */
  const synonyms_by_form = new Map();

  for (const group of groups) {
    const words = group.map((word) => word.toLowerCase());

    for (const word of words) {
      for (const form of readWordForms(word)) {
        const synonyms = synonyms_by_form.get(form) ?? new Set();

        for (const synonym of words) synonyms.add(synonym);

        synonyms_by_form.set(form, synonyms);
      }
    }
  }

  return (term) => {
    /** @type {Map<string, number>} */
    const penalties = new Map();

    for (const form of readWordForms(term)) {
      if (form !== term) penalties.set(form, PLURAL_PENALTY);
    }

    for (const synonym of synonyms_by_form.get(term) ?? []) {
      for (const form of readWordForms(synonym)) {
        if (form !== term && !penalties.has(form)) penalties.set(form, SYNONYM_PENALTY);
      }
    }

    return [...penalties].map(([form, penalty]) => ({ term: form, penalty }));
  };
}
