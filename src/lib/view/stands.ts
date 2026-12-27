// Where a comment shows on the prototype, from step to step. It stays on what it's about until the agent
// did it. That step has its check, and the next one nothing of it.
import { isOpen, lastOf, olderOf, saidOn } from '../core/comment.ts';
import type { About, Comment, Said, Step } from '../core/types.ts';

/** What shows of a prototype: a step of a version, its newest or an `older` one that was opened. */
export type On = { version: string; step: number; older: boolean };

/** The step that did what was said there at one time. Nothing while that isn't done. */
const doneOn = ({ step }: Comment, { answer }: Said): number | undefined =>
	// Kept from before that was noted, it's of the step it was made on.
	answer?.done ? (answer.step ?? step) : undefined;

/** Whether `step` did any of what was said there: after a reply it's done again, on another one. */
const didAny = (comment: Comment, step: number) =>
	saidOn(comment).some((said) => doneOn(comment, said) === step);

/**
 * Whether a comment shows there, or what a new one that's half written is about; `steps` are those of its
 * version. An `older` step has what was made there, or done there. The newest has the rest until the step
 * after the one that did it, but not what's for an older step: that's of another page than this one. A
 * resolved one shows on none.
 */
export function standsOn(one: Comment | About, on: On, steps: Step[]): boolean {
	const comment = 'number' in one ? one : undefined;
	if (one.version !== on.version || comment?.resolved) return false;
	if (on.older) return one.step === on.step || Boolean(comment && didAny(comment, on.step));
	if (olderOf(one, steps)) return false;
	const done = comment && doneOn(comment, lastOf(comment));
	return done === undefined || done >= on.step;
}

/**
 * Whether its check alone shows there: what it's on was changed for it, so its mark is of the past. One
 * that's open again has its mark.
 */
export const isDoneOn = (comment: Comment, step: number) =>
	!isOpen(comment) && didAny(comment, step);
