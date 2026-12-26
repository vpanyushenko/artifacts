/** @typedef {{ character: string; key: string; is_digit: boolean }} RollingColumn */

/** @param {string} character */
function isDigit(character) {
  return character >= "0" && character <= "9";
}

/**
 * The columns a rolling number draws, each keyed by what it is rather than where it sits, so a
 * value that grows a digit ("$9.99" to "$10.00", "+999" to "+1,000") keeps every column it had and
 * only the new ones appear. A digit is keyed by its place from the right; a separator by the place
 * of the digit before it; a sign or other prefix by how far it sits before the first digit, and a
 * unit by how far it sits after the last one. A key keeps its column while its character changes,
 * as a sign does going from "+" to "-".
 *
 * @param {string} text
 * @returns {RollingColumn[]}
 */
export function splitRollingColumns(text) {
  const characters = [...text];
  const digit_count = characters.filter(isDigit).length;
  const first_digit_index = characters.findIndex(isDigit);
  const prefix_length = first_digit_index === -1 ? characters.length : first_digit_index;
  let digits_seen = 0;
  let after_digit_count = 0;

  return characters.map((character, index) => {
    if (isDigit(character)) {
      const place = digit_count - digits_seen;

      digits_seen += 1;
      after_digit_count = 0;

      return { character, key: `digit:${place}`, is_digit: true };
    }

    if (digits_seen === 0) {
      return { character, key: `prefix:${prefix_length - index - 1}`, is_digit: false };
    }

    const place = digit_count - digits_seen + 1;
    const key =
      digits_seen === digit_count
        ? `suffix:${after_digit_count}`
        : `separator:${place}:${after_digit_count}`;

    after_digit_count += 1;

    return { character, key, is_digit: false };
  });
}

/** @param {string} text */
function readRollingNumber(text) {
  const numeric_text = text.replace(/[^\d.-]/g, "");

  return numeric_text ? Number(numeric_text) : Number.NaN;
}

/**
 * Where each digit column's wheel turns to for a new value, keyed like the columns. A position
 * counts whole steps and moves only by the steps between two digits, so a wheel rolls on from 9 to
 * 0 instead of back through 8 to 1. Wheels turn the way the number moved; when the text does not
 * read as a number, each takes the shorter way round.
 *
 * @param {{ previous_text: string; previous_positions: Map<string, number>; text: string }} options
 * @returns {Map<string, number>}
 */
export function turnRollingWheels({ previous_text, previous_positions, text }) {
  const direction = Math.sign(readRollingNumber(text) - readRollingNumber(previous_text));
  /** @type {Map<string, number>} */
  const positions = new Map();

  for (const column of splitRollingColumns(text)) {
    if (!column.is_digit) continue;

    const digit = Number(column.character);
    const previous_position = previous_positions.get(column.key);

    if (previous_position === undefined) {
      positions.set(column.key, digit);
      continue;
    }

    const previous_digit = ((previous_position % 10) + 10) % 10;
    const forward_steps = (digit - previous_digit + 10) % 10;
    const backward_steps = forward_steps === 0 ? 0 : forward_steps - 10;
    let steps = forward_steps;

    if (direction < 0) steps = backward_steps;
    else if (!(direction > 0) && forward_steps > 5) steps = backward_steps;

    positions.set(column.key, previous_position + steps);
  }

  return positions;
}
