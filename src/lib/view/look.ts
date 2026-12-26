import type { Comment } from '../core/types.ts';

/** How a comment looks once it's sent: with the agent, or done or not in its word. New ones have none. */
export type Look = 'sent' | 'done' | 'undone';

export function lookOf({ sent, answer }: Pick<Comment, 'sent' | 'answer'>): Look | undefined {
	if (answer) return answer.done ? 'done' : 'undone';
	return sent && 'sent';
}

/** Each in words, for a screen reader. */
export const says: Record<Look, string> = { sent: 'sent', done: 'done', undone: 'not done' };

export const saysOf = (comment: Pick<Comment, 'sent' | 'answer'>) => {
	const look = lookOf(comment);
	return look ? says[look] : 'not sent';
};
