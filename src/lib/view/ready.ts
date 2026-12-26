import { listOf, stepName } from '../core/step.ts';
import type { At } from '../core/types.ts';

/**
 * What's said of a step as it's ready: `B is now v2`, `C is ready` for a new version, or `v2 is ready`
 * where there's only one. And which step it came from, `on`, unless that's the one before.
 */
export function ready({ version, step }: At, on: At | undefined, several: boolean): string {
	const isBefore = on?.version !== version || step === on.step + 1;
	const from = isBefore ? '' : `, from ${stepName(on.step)}`;
	if (!several) return `${stepName(step)} is ready${from}`;
	return step === 1 ? `${version} is ready` : `${version} is now ${stepName(step)}${from}`;
}

/** What's said of one its agent was to change, and left as it was. */
export const still = ({ version, step }: At) => `${version} is still ${stepName(step)}`;

/** What's said of those it was to change and never came to. */
export const notChanged = (letters: string[]) =>
	`${listOf(letters)} ${letters.length > 1 ? 'weren’t' : 'wasn’t'} changed.`;

/** The same, of those that were removed before their turn. */
export const goneBefore = (letters: string[]) =>
	letters.length > 1
		? `${listOf(letters)} were removed, so they weren’t changed.`
		: `${listOf(letters)} was removed, so it wasn’t changed.`;
