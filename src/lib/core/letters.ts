// A version is known by a letter. What there was before there could be several is A.
import type { At } from './types.ts';

export const firstLetter = 'A';

/** One letter, or two past Z. It names a folder too, so it holds nothing a path could use. */
export const isLetter = (value: unknown): value is string =>
	typeof value === 'string' && /^[A-Z]{1,2}$/.test(value);

/** Its place in the order: A is 1, Z 26, AA 27. */
export const placeOf = (letter: string) =>
	[...letter].reduce((sum, one) => sum * 26 + one.charCodeAt(0) - 64, 0);

export const byLetter = (a: string, b: string) => placeOf(a) - placeOf(b);

function letterAt(place: number): string {
	const last = String.fromCharCode(65 + ((place - 1) % 26));
	return place > 26 ? letterAt(Math.floor((place - 1) / 26)) + last : last;
}

/** The `count` letters after the last of `used`, those of removed versions among them. */
export function nextLetters(used: string[], count: number): string[] {
	const last = Math.max(0, ...used.map(placeOf));
	return Array.from({ length: count }, (_, at) => letterAt(last + at + 1)).filter(isLetter);
}

/**
 * Which step of which version `value` names. One kept before there were several says its step alone,
 * as `version`.
 */
export function readAt(value: unknown): At | undefined {
	const { version, step } = Object(value);
	if (isStep(version)) return { version: firstLetter, step: version };
	return isLetter(version) && isStep(step) ? { version, step } : undefined;
}

const isStep = (value: unknown): value is number =>
	Number.isSafeInteger(value) && Number(value) > 0;
