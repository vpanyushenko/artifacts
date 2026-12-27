// Where a comment shows on the prototype, from step to step. It stays on what it's about until the agent
// did it. That step has its check, and the next one nothing of it.
import { lastOf, saidOn } from '../core/comment.ts';
import type { Comment } from '../core/types.ts';

/** The step it was done on. Nothing while it's open. */
function doneOn(comment: Comment): number | undefined {
	const { answer } = lastOf(comment);
	// Kept from before that was noted, it's of the step it was made on.
	return answer?.done ? (answer.step ?? comment.step) : undefined;
}

/**
 * Whether it shows on `step`: on its version's newest until the step after the one that did it, and on an
 * `older` one that was opened when it was made there, or done there. A resolved one shows on none.
 */
export function standsOn(comment: Comment, step: number, older: boolean): boolean {
	if (comment.resolved) return false;
	const done = doneOn(comment);
	if (!older) return done === undefined || done >= step;
	return (
		comment.step === step ||
		saidOn(comment).some(({ answer }) => answer?.done && answer.step === step)
	);
}

/** Whether its check alone shows there: what it's on was changed for it, so its mark is of the past. */
export const isDoneOn = (comment: Comment, step: number) => doneOn(comment) === step;
