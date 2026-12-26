import type { At } from './types.ts';

/** What a step of a version's history is called, to the person and to the agent. */
export const stepName = (step: number) => `v${step}`;

/** The same, with its version: `B v2`. */
export const atName = ({ version, step }: At) => `${version} ${stepName(step)}`;

/** Letters in a sentence: `A, B and C`. */
export const listOf = (letters: string[]) =>
	letters.length > 1
		? `${letters.slice(0, -1).join(', ')} and ${letters.at(-1)}`
		: letters.join('');

/** Said of one whose page wasn't checked to the end, ahead of what did that. */
export const cutShort = 'Its check at every size was cut short.';
