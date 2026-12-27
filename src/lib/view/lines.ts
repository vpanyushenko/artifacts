// What was said on comments, a line each, as a list or a chat has them: how each stands, and what can be
// done with it now.
import { isWaiting, lastOf, saidOn } from '../core/comment.ts';
import type { About, Answer, Comment, Said, SentComment, Unsent } from '../core/types.ts';
import { answeredLook, type Look, lookOf } from './look.ts';

/** What can be done with a comment. */
export type Does = 'reply' | 'edit' | 'resolve' | 'delete';

/** How a line opens its comment on the prototype: to read it, or to write in it at once. */
export type How = 'read' | 'edit' | 'reply';

export type Line = {
	/** Its own among the others: what was said, by its id. */
	key: string;
	/** `draft`: half written. `waits`: still to go to the agent. */
	state: Look | 'draft' | 'waits' | 'deleted';
	/** The comment it's of, as it is now. None for one still to be added, nor for one deleted since. */
	comment?: Comment;
	/** What's half written. */
	draft?: Unsent;
	about: Pick<About, 'on' | 'shape' | 'version' | 'step' | 'newest' | 'size'>;
	/** What its comment is known by. None for one still to be added. */
	number?: number;
	words: string;
	answer?: Answer;
	/** What the comment it's a reply to was made with. */
	to?: string;
	/** Whether the agent had it before, in other words. */
	changed?: boolean;
	/** What can be done with it now. Only what was said last on a comment can be changed. */
	does: Does[];
	/** When it was said, in milliseconds. */
	at: number;
};

/** What was sent in one message, as the chat that holds it has that. */
export type Message = { id: string; comments?: SentComment[]; began?: number };

/** What can be done with a comment now. While an agent is at `work`, one it has can still get its answer. */
export function doesOf(comment: Comment, working: boolean): Does[] {
	const look = lookOf(comment);
	if (look === 'resolved') return ['reply', 'delete'];
	const canReply = look && !(look === 'sent' && working);
	return [...(canReply ? (['reply'] as const) : []), 'edit', 'resolve', 'delete'];
}

const timeOf = (date: string) => Date.parse(date) || 0;

/** The line of `said`, one of the things said on `comment`. */
export function lineOf(comment: Comment, said: Said, working: boolean): Line {
	const isLast = said.id === lastOf(comment).id;
	const past = said.answer ? answeredLook(said.answer) : 'sent';
	return {
		key: said.id,
		state: isLast ? (lookOf(comment) ?? 'waits') : past,
		comment,
		about: comment,
		number: comment.number,
		words: said.words,
		answer: said.answer,
		...(said.id !== comment.id && { to: comment.words }),
		does: isLast ? doesOf(comment, working) : [],
		at: timeOf(said.made),
	};
}

/** The line of something half written: a new comment, or a reply to `comment`. */
export const draftOf = (draft: Unsent, about: Line['about'], comment?: Comment): Line => ({
	key: draft.id,
	state: 'draft',
	draft,
	about,
	...(comment && { comment, number: comment.number, to: comment.words }),
	words: draft.words,
	does: ['edit', 'delete'],
	at: draft.at,
});

/** What went in a message and has gone on since, as it was then. Its comment can be deleted by `now`. */
function lineThen(was: SentComment, now: Comment | undefined): Line {
	const said = lastOf(was);
	const look = said.answer ? answeredLook(said.answer) : 'sent';
	return {
		key: said.id,
		state: now ? look : 'deleted',
		comment: now,
		about: was,
		number: now?.number ?? was.number,
		words: said.words,
		answer: said.answer,
		...(said.id !== was.id && { to: was.words }),
		does: [],
		at: timeOf(said.made),
	};
}

/**
 * A chat's lines, for the `messages` it has: those of what was `sent` in each, by its id; the `others`,
 * which are in none of them, as one resolved before it went; and what `waits` to go, with the `drafts`.
 */
export function linesInChat(
	messages: Message[],
	{ comments, drafts, working }: { comments: Comment[]; drafts: Line[]; working: boolean },
) {
	const byId = new Map(comments.map((one) => [one.id, one]));
	/** What a message has as it is now, and all that any has. */
	const now = new Set<string>();
	const all = new Set<string>();
	const sent = new Map<string, Line[]>();
	for (const { id, comments: its = [] } of messages) {
		const lines = its.map((was) => {
			const comment = byId.get(was.id);
			const { id: key } = lastOf(was);
			const said = comment && saidOn(comment).find((one) => one.id === key);
			all.add(key);
			if (!comment || said?.sent?.in !== id) return lineThen(was, comment);
			now.add(key);
			return { ...lineOf(comment, said, working), changed: was.was !== undefined };
		});
		sent.set(id, lines);
	}
	const waits = comments.filter(isWaiting).map((one) => lineOf(one, lastOf(one), working));
	const others = comments.flatMap((comment) => {
		const last = lastOf(comment);
		const isTold = (said: Said) =>
			said === last ? isWaiting(comment) || now.has(said.id) : all.has(said.id);
		return saidOn(comment)
			.filter((said) => !isTold(said))
			.map((said) => lineOf(comment, said, working));
	});
	const inOrder = (lines: Line[]) => lines.sort((a, b) => a.at - b.at);
	return { sent, others: inOrder(others), waits: inOrder([...waits, ...drafts]) };
}

/** Those of each version together, in the order each version came first. */
export const byVersion = (lines: Line[]): Line[][] => [
	...Map.groupBy(lines, ({ about }) => about.version).values(),
];
