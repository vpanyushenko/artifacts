/**
 * Converts string to title case
 *
 * @param {string} str - The string
 * @param {Object} [options] - The string
 * @param {number} [options.length=2] - The minimum length of the string to check. Default is `2`
 * @param {string[]} [options.forceUpper=[]] - Strings to force upper case. Default is `[]`
 * @param {string[]} [options.forceLower=[]] - Strings to force lower case. Default is `[]`
 * @param {string[][]} [options.replace] - Strings to force lower case
 * @returns {string}
 */
const titleCase = (str, options = { length: 2, forceUpper: [], forceLower: [], replace: [[]] }) => {
  const { length = 2, forceLower = [], forceUpper = [], replace = [[]] } = options;

  const FORCE_UPPER = forceUpper.map((str) => str.toLowerCase());
  const FORCE_LOWER = forceLower.map((str) => str.toLowerCase());
  const REPLACE = /** @type {string[][]} */ (
    replace
      .map((array) => {
        if (array.length === 2) {
          const [find, replace] = array;

          return [find.toLowerCase(), replace.toLowerCase()];
        }
      })
      .filter(Boolean)
  );

  if (!str) return "";
  if (str.length < length) return str;

  const array = str.split("_").filter(Boolean);

  return array
    .map((string) => {
      const lower = string.toLowerCase();

      for (const [find, replace] of REPLACE) {
        if (lower === find) {
          string = replace;
        }
      }

      if (FORCE_UPPER.includes(lower)) {
        return string.toUpperCase();
      }

      if (FORCE_LOWER.includes(lower)) {
        return string.toLowerCase();
      }

      return string.replace(/\w\S*/g, (txt) => {
        return txt.charAt(0).toUpperCase() + txt.substring(1).toLowerCase();
      });
    })
    .filter(Boolean)
    .join(" ");
};

/**
 * Converts string to uppercase
 *
 * @param {string} str - The string
 * @param {Number} [length=2] - The string equal or shorter will be upper cased. Default is `2`
 * @returns {string}
 */
const upperCase = (str, length = 2) => {
  if (!str) return "";
  if (str.length > length) return str;

  return `${str}`.toUpperCase();
};

/**
 * Converts a string to a boolean
 *
 * @param {?(string | Boolean | Number)} str
 * @returns {Boolean | null}
 */
const stringToBoolean = (str) => {
  if (!str) return null;

  str = str.toString();

  if (str === "true" || str.toLowerCase().trim() === "true" || str.trim() === "1") {
    return true;
  }

  if (str === "false" || str.toLowerCase().trim() === "false" || str.trim() === "0") {
    return false;
  }

  console.log(`Cannot convert ${str} to boolean`);
  return null;
};

/**
 * Increments a string. If it end in 1 it becomes a 2, A becomes B, etc.
 *
 * @param {String | Number} current_string
 * @param {Number | null} use_index - Which index you want to increment from. Defaults to null
 * @returns {string}
 */
const incrementString = (current_string, use_index = null) => {
  /** @param {string} string @param {number} index @param {string} character */
  const replaceCharAt = (string, index, character) => {
    const chars = string.split("");

    chars[index] = character;
    return chars.join("");
  };

  current_string = current_string.toString();

  current_string = current_string.trim();

  const split = current_string.split(" ").filter(Boolean);
  const split_length = split.length;
  let suffix = split.pop();
  let prefix = split.join(" ").trim();

  if (!suffix) return current_string;

  if (use_index === undefined || use_index === null || use_index < 0) {
    use_index = suffix.length - 1;
  }

  let incrementChar = suffix[use_index];

  // console.log(current_string, use_index, incrementChar, prefix, suffix, split_length);

  if (incrementChar == "9" || incrementChar == "z" || incrementChar == "Z") {
    if (incrementChar == "9") {
      suffix = replaceCharAt(/** @type {string} */ (suffix), use_index, "0");
    } else {
      suffix = replaceCharAt(/** @type {string} */ (suffix), use_index, "A");
    }

    if (use_index === 0 && incrementChar == "9") {
      suffix = `1${suffix}`;
      return `${prefix} ${suffix}`;
    } else if (use_index === 0) {
      suffix = `${suffix}A`;
      return `${prefix} ${suffix}`;
    }

    current_string = `${prefix} ${suffix}`;

    return incrementString(current_string, use_index - 1);
  } else {
    let replaceChar = String.fromCharCode(incrementChar.charCodeAt(0) + 1);

    suffix = replaceCharAt(/** @type {string} */ (suffix), use_index, replaceChar);
  }

  if (!prefix) {
    return suffix || "";
  }

  return `${prefix} ${suffix}`;
};

/**
 * Fixes a sentence so that is there is a number in it, the plural words are made singular
 *
 * @param {string} string - The message to parse
 * @returns {string}
 */
const fixPlurality = (string) => {
  if (!string || typeof string !== "string") return string;

  //Sometimes an message will have plural numbers in it. If the number is equal to one, we'll convert the grammar into singular terms.
  const words = string.split(" ");

  words
    .map((word, i) => {
      if (word === "1" || word === "one") {
        //check the previous word for plurality
        if (i > 0) {
          if (words[i - 1] === "are") {
            words[i - 1] = "is";
          }

          if (words[i - 1] === "were") {
            words[i - 1] = "was";
          }
        }

        if (words[i + 1]?.endsWith("ies")) {
          words[i + 1] = words[i + 1].slice(0, -3) + "y";
        } else if (words[i + 1]?.endsWith("s")) {
          words[i + 1] = words[i + 1].slice(0, -1);
        }

        if (words[i + 2] === "were") {
          words[i + 2] = "was";
        }

        if (words[i + 2] === "are") {
          words[i + 2] = "is";
        }
      }
    })
    .filter(Boolean);

  return words.join(" ");
};

/**
 * Returns a string in snake case
 *
 * @param {string} string
 * @returns {string}
 */
const snakeCase = (string) => {
  if (!string || typeof string !== "string") return string;

  return string
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .replace(/\s+/g, "_")
    .toLowerCase();
};

/**
 * Removes all spaces from a string
 *
 * @param {string} string
 * @returns {string}
 */
const removeSpaces = (string) => {
  if (!string || typeof string !== "string") return string;

  return string.replace(/\s/g, "");
};

/**
 * Removes all special characters from a string
 *
 * @param {string} string
 * @returns {string}
 */
const removeSpecialCharacters = (string) => {
  if (!string || typeof string !== "string") return string;

  return string.replace(/[^a-zA-Z0-9 ]/g, "");
};

/** @param {string} email */
const emailToName = (email) =>
  email
    .split("@")[0]
    .split(".")
    .join(" ")
    .split("_")
    .join(" ")
    .split("-")
    .join(" ")
    .split(" ")
    .map((s) => titleCase(s))
    .join(" ");

export {
  titleCase,
  stringToBoolean,
  incrementString,
  fixPlurality,
  snakeCase,
  removeSpaces,
  removeSpecialCharacters,
  upperCase,
  emailToName
};
