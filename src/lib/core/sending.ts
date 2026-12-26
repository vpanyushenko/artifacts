// What becomes of a comment once it's sent. It goes to the agent in a message, by that message's id,
// and stays in it whatever comes of it. The agent's word on it is its answer; the person closes it, or
// reopens it to send again. Beside what the feed says, the file keeps `heard`, the words the agent has
// of it, so a later change or a delete can be told as one.
import { readComment, readWords } from './comment.ts';
import { isDeleted, isGone } from './folder.ts';
import type { Answer, Comment, GoneComment, SentComment } from './types.ts';

type Kept = Record<string, unknown>;
type Change = (id: string, edit: (comments: unknown[]) => boolean) => Promise<boolean>;

export const isNew = ({ sent, answer }: Pick<Comment, 'sent' | 'answer'>) => !sent && !answer;

const heardOf = (kept: Kept) => readWords(kept.heard);

/** The agent hasn't got it, for all it knows. */
function forget(kept: Kept) {
	delete kept.sent;
	delete kept.answer;
	delete kept.heard;
}

/** Changed or wanted again, so it's the person's to send. */
export function takeOut(kept: Kept) {
	delete kept.sent;
	delete kept.answer;
}

/** Nothing came of the message it was in. */
function putBack(kept: Kept, { sent }: Comment) {
	if (sent?.begun) {
		if (sent.was) kept.heard = sent.was;
		else delete kept.heard;
	}
	delete kept.sent;
}

export function keepSent(change: Change) {
	/** Goes through those that can be read. Gives whether the change was kept. */
	const each = (id: string, does: (kept: Kept, comment: Comment) => boolean) =>
		change(id, (comments) => {
			let isChanged = false;
			for (const one of comments) {
				const comment = readComment(one);
				if (comment && does(one as Kept, comment)) isChanged = true;
			}
			return isChanged;
		});

	return {
		/** Puts those of `ids` that are still to be sent in the message `message`, and gives them. */
		async send(id: string, ids: string[], message: string): Promise<Comment[]> {
			const sent: Comment[] = [];
			const isKept = await each(id, (kept, comment) => {
				if (!ids.includes(comment.id) || isGone(kept) || !isNew(comment)) return false;
				const now = { in: message };
				kept.sent = now;
				sent.push({ ...comment, sent: now });
				return true;
			});
			return isKept ? sent : [];
		},
		/**
		 * The agent gets the message `message` now. Gives the comments in it as they are by now, with
		 * those it has already that were changed since, and those it has that were deleted.
		 */
		async begin(id: string, message: string) {
			const comments: SentComment[] = [];
			const gone: GoneComment[] = [];
			await each(id, (kept, { sent, answer, ...comment }) => {
				const heard = heardOf(kept);
				if (isDeleted(kept)) {
					if (!heard) return false;
					const { id, on, version } = comment;
					gone.push({ id, words: heard, on, version, ...(!answer && { undo: true }) });
					forget(kept);
					return true;
				}
				const isChanged = Boolean(heard) && heard !== comment.words;
				const isIn = sent?.in === message || (isChanged && isNew({ sent, answer }));
				if (!isIn || isGone(kept)) return false;
				kept.sent = { in: message, begun: true, ...(heard && { was: heard }) };
				kept.heard = comment.words;
				comments.push({
					...comment,
					...(heard && (isChanged ? { was: heard } : { again: true })),
				});
				return true;
			});
			return { comments, gone };
		},
		/** Nothing came of that message, so its comments are the person's to send again. */
		release: (id: string, message: string) =>
			each(id, (kept, comment) => {
				if (comment.sent?.in !== message || comment.answer) return false;
				putBack(kept, comment);
				return true;
			}),
		/** The same for every message but those in `done`, as when the app closed in the middle of one. */
		releaseBut: (id: string, done: string[]) =>
			each(id, (kept, comment) => {
				if (!comment.sent || comment.answer || done.includes(comment.sent.in)) return false;
				putBack(kept, comment);
				return true;
			}),
		/** Keeps what the agent said of those in the message `message`. One it said nothing of stays as sent. */
		settle: (id: string, message: string, answers: Map<string, Answer>) =>
			each(id, (kept, comment) => {
				const answer = answers.get(comment.id);
				if (!answer || comment.sent?.in !== message || isDeleted(kept)) return false;
				kept.answer = answer;
				return true;
			}),
	};
}
