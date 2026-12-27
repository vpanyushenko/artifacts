import { type isOpen, lastOf } from '../core/comment.ts';
import type { Answer } from '../core/types.ts';

/**
 * How a comment looks once it's sent: with the agent, done or not in its word, or resolved, which is the
 * person's. One that's still to go has none.
 */
export type Look = 'sent' | 'done' | 'undone' | 'resolved';

export const answeredLook = ({ done }: Answer): Look => (done ? 'done' : 'undone');

export function lookOf(comment: Parameters<typeof isOpen>[0]): Look | undefined {
	if (comment.resolved) return 'resolved';
	const { sent, answer } = lastOf(comment);
	return answer ? answeredLook(answer) : sent && 'sent';
}

/** Each in words, for a screen reader. */
export const says: Record<Look, string> = {
	sent: 'sent',
	done: 'done',
	undone: 'not done',
	resolved: 'resolved',
};
