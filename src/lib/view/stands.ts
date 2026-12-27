// Where a comment shows on the prototype, from step to step. It stays on what it's about until the agent
// did it. That step has its check, and the next one nothing of it.
import { isOpen, lastOf, saidOn } from '../core/comment.ts';
import type { Comment, Said } from '../core/types.ts';

/** The step that did what was said there at one time. Nothing while that isn't done. */
const doneOn = ({ step }: Comment, { answer }: Said): number | undefined =>
	// Kept from before that was noted, it's of the step it was made on.
	answer?.done ? (answer.step ?? step) : undefined;

/** Whether `step` did any of what was said there: after a reply it's done again, on another one. */
const didAny = (comment: Comment, step: number) =>
	saidOn(comment).some((said) => doneOn(comment, said) === step);

/**
 * Whether it shows on `step`: on its version's newest until the step after the one that did it, and on an
 * `older` one that was opened when it was made there, or done there. A resolved one shows on none.
 */
export function standsOn(comment: Comment, step: number, older: boolean): boolean {
	if (comment.resolved) return false;
	if (older) return comment.step === step || didAny(comment, step);
	const done = doneOn(comment, lastOf(comment));
	return done === undefined || done >= step;
}

/**
 * Whether its check alone shows there: what it's on was changed for it, so its mark is of the past. One
 * that's open again has its mark.
 */
export const isDoneOn = (comment: Comment, step: number) =>
	!isOpen(comment) && didAny(comment, step);
