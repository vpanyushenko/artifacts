/** @param {number | undefined} value @returns {value is number} */
function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Convert the shortest lossless decimal representation of a JavaScript number into an integer
 * coefficient and base-10 exponent. Keeping the calculation in decimal BigInts avoids both binary
 * floating-point drift and fixed-precision rounding that can erase very small steps or alter safe
 * integers.
 *
 * @param {number} value
 */
function toDecimal(value) {
  const [mantissa, scientific_exponent = "0"] = value.toString().toLowerCase().split("e");
  const is_negative = mantissa.startsWith("-");
  const unsigned_mantissa = is_negative ? mantissa.slice(1) : mantissa;
  const [whole, fraction = ""] = unsigned_mantissa.split(".");
  const digits = `${whole}${fraction}`.replace(/^0+(?=\d)/, "");
  const coefficient = BigInt(`${is_negative ? "-" : ""}${digits}`);

  return {
    coefficient,
    exponent: Number(scientific_exponent) - fraction.length
  };
}

/** @param {number} exponent */
function powerOfTen(exponent) {
  return 10n ** BigInt(exponent);
}

/**
 * @param {{ coefficient: bigint; exponent: number }} decimal
 * @param {number} common_exponent
 */
function scaleDecimal(decimal, common_exponent) {
  return decimal.coefficient * powerOfTen(decimal.exponent - common_exponent);
}

/** @param {bigint} dividend @param {bigint} divisor */
function floorDivide(dividend, divisor) {
  const quotient = dividend / divisor;
  const remainder = dividend % divisor;

  return remainder !== 0n && dividend < 0n ? quotient - 1n : quotient;
}

/** @param {bigint} dividend @param {bigint} divisor */
function ceilDivide(dividend, divisor) {
  const quotient = dividend / divisor;
  const remainder = dividend % divisor;

  return remainder !== 0n && dividend > 0n ? quotient + 1n : quotient;
}

/** @param {bigint} coefficient @param {number} exponent */
function fromDecimal(coefficient, exponent) {
  return Number(`${coefficient}e${exponent}`);
}

/** @param {{ min?: number; max?: number; step?: number }} constraints */
export function hasValidStepperConstraints({ min, max, step = 1 }) {
  return (
    isFiniteNumber(step) && step > 0 && !(isFiniteNumber(min) && isFiniteNumber(max) && min > max)
  );
}

/**
 * @param {{
 *   value?: number;
 *   direction: -1 | 1;
 *   min?: number;
 *   max?: number;
 *   step?: number;
 * }} options
 */
export function adjustStepperValue({ value, direction, min, max, step = 1 }) {
  if (!hasValidStepperConstraints({ min, max, step })) return value;
  if (isFiniteNumber(value) && direction === -1 && isFiniteNumber(min) && value <= min) {
    return value;
  }

  if (isFiniteNumber(value) && direction === 1 && isFiniteNumber(max) && value >= max) {
    return value;
  }

  const step_decimal = toDecimal(step);
  const base_decimal = toDecimal(isFiniteNumber(min) ? min : 0);
  const value_decimal = isFiniteNumber(value) ? toDecimal(value) : null;
  const min_decimal = isFiniteNumber(min) ? toDecimal(min) : null;
  const max_decimal = isFiniteNumber(max) ? toDecimal(max) : null;
  const common_exponent = Math.min(
    step_decimal.exponent,
    base_decimal.exponent,
    value_decimal?.exponent ?? Number.POSITIVE_INFINITY,
    min_decimal?.exponent ?? Number.POSITIVE_INFINITY,
    max_decimal?.exponent ?? Number.POSITIVE_INFINITY
  );

  const step_integer = scaleDecimal(step_decimal, common_exponent);
  const base_integer = scaleDecimal(base_decimal, common_exponent);
  const min_position = min_decimal
    ? ceilDivide(scaleDecimal(min_decimal, common_exponent) - base_integer, step_integer)
    : null;

  const max_position = max_decimal
    ? floorDivide(scaleDecimal(max_decimal, common_exponent) - base_integer, step_integer)
    : null;

  let next_position;

  if (!value_decimal) {
    next_position = direction === 1 ? (min_position ?? 0n) : (max_position ?? 0n);
  } else {
    const value_integer = scaleDecimal(value_decimal, common_exponent);
    const distance = value_integer - base_integer;
    const is_step_aligned = distance % step_integer === 0n;
    /** @type {bigint} */
    let current_position;

    if (is_step_aligned) current_position = distance / step_integer;
    else if (direction === 1) current_position = ceilDivide(distance, step_integer);
    else current_position = floorDivide(distance, step_integer);

    next_position = is_step_aligned ? current_position + BigInt(direction) : current_position;
  }

  if (min_position !== null && next_position < min_position) next_position = min_position;
  if (max_position !== null && next_position > max_position) next_position = max_position;

  const next_value = fromDecimal(base_integer + next_position * step_integer, common_exponent);

  return isFiniteNumber(next_value) ? next_value : value;
}

/**
 * @param {{
 *   value?: number;
 *   direction: -1 | 1;
 *   min?: number;
 *   max?: number;
 *   step?: number;
 * }} options
 */
export function canAdjustStepperValue({ value, direction, min, max, step = 1 }) {
  if (!hasValidStepperConstraints({ min, max, step })) return false;

  const next_value = adjustStepperValue({ value, direction, min, max, step });

  return isFiniteNumber(next_value) && !Object.is(next_value, value);
}
