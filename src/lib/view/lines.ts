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

/** What was sent in one message, as the chat that holds it has that, and whether its agent is done with it. */
export type Message = {
	id: string;
	comments?: SentComment[];
	began?: number;
	isOver: boolean;
};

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
 * A chat can hear of a message a moment before or after its comments say they're in it. Meanwhile each
 * is where it was, and never in two places.
 */
export function linesInChat(
	messages: Message[],
	{ comments, drafts, working }: { comments: Comment[]; drafts: Line[]; working: boolean },
) {
	const byId = new Map(comments.map((one) => [one.id, one]));
	const known = new Set(messages.map(({ id }) => id));
	/** What a message has as it is now, and all that any has. */
	const now = new Set<string>();
	const all = new Set<string>();
	const sent = new Map<string, Line[]>();
	for (const { id, comments: its = [], isOver } of messages) {
		const lines = its.map((was) => {
			const comment = byId.get(was.id);
			const { id: key } = lastOf(was);
			const said = comment && saidOn(comment).find((one) => one.id === key);
			all.add(key);
			const isIn = said?.sent?.in === id;
			const isAhead = !isOver && comment && isWaiting(comment) && said === lastOf(comment);
			if (!comment || !said || !(isIn || isAhead)) return lineThen(was, comment);
			now.add(key);
			const line = lineOf(comment, said, working);
			const state = line.state === 'waits' ? ('sent' as const) : line.state;
			return { ...line, state, changed: was.was !== undefined };
		});
		sent.set(id, lines);
	}
	/** Whether it's in a message this chat hasn't heard of yet. */
	const isBehind = (comment: Comment) => {
		const { sent, answer } = lastOf(comment);
		return !comment.resolved && !answer && Boolean(sent && !known.has(sent.in));
	};
	const waits = comments.filter(
		(one) => !now.has(lastOf(one).id) && (isWaiting(one) || isBehind(one)),
	);
	const others = comments.flatMap((comment) => {
		const last = lastOf(comment);
		const isTold = (said: Said) =>
			said === last ? waits.includes(comment) || now.has(said.id) : all.has(said.id);
		return saidOn(comment)
			.filter((said) => !isTold(said))
			.map((said) => lineOf(comment, said, working));
	});
	const inOrder = (lines: Line[]) => lines.sort((a, b) => a.at - b.at);
	const waiting = waits.map((one) => lineOf(one, lastOf(one), working));
	return { sent, others: inOrder(others), waits: inOrder([...waiting, ...drafts]) };
}

/** Those of each version together, in the order each version came first. */
export const byVersion = (lines: Line[]): Line[][] => [
	...Map.groupBy(lines, ({ about }) => about.version).values(),
];
