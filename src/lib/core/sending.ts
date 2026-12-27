// What becomes of a comment once it's sent. It goes to the agent in a message, by that message's id,
// and stays in it whatever comes of it. The agent's word on it is its answer; the person closes it, or
// reopens it to send again. Beside what the feed says, the file keeps two things of it, so a later
// change or a delete can be told as one: `heard`, the words the agent had of it in a message that was
// done, and `told`, what the message it's at tells it. That one counts once the message is done, and
// for nothing if it's stopped, fails or the app closes.
import { isNew, readComment, readWords } from './comment.ts';
import { isDeleted, isGone } from './folder.ts';
import { firstLetter } from './letters.ts';
import type { Answer, Comment, GoneComment, SentComment } from './types.ts';

type Kept = Record<string, unknown>;
type Change = (id: string, edit: (comments: unknown[]) => boolean) => Promise<boolean>;

/** Nothing, when the agent doesn't have it. A drawing it has can be without words. */
const heardOf = (kept: Kept) =>
	typeof kept.heard === 'string' ? (readWords(kept.heard) ?? '') : undefined;

/** What the message the agent is at tells it: the comment's words, or that it's `gone`. */
type Told = { in: string } & ({ words: string } | { gone: true });
const toldOf = (kept: Kept): { in?: unknown; words?: unknown; gone?: unknown } => Object(kept.told);
const tell = (kept: Kept, told: Told) => {
	kept.told = told;
};

/** Changed or wanted again, so it's the person's to send. */
export function takeOut(kept: Kept) {
	delete kept.sent;
	delete kept.answer;
}

/** Whether the agent has it, or may have by the end of its message, and wasn't told that it's gone. */
export const isWithAgent = (kept: Kept) => heardOf(kept) !== undefined || Boolean(kept.told);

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
	/** Nothing came of the messages `isOver` picks: what they told is as if it wasn't. */
	const giveBack = (id: string, isOver: (message: unknown) => boolean) =>
		each(id, (kept, { sent, answer }) => {
			const isTold = 'told' in kept && isOver(toldOf(kept).in);
			const isSent = Boolean(sent) && !answer && isOver(sent?.in);
			if (isTold) delete kept.told;
			if (isSent) delete kept.sent;
			return isTold || isSent;
		});

	return {
		/** Puts those of `ids` on the version `letter` that are still to be sent in the message `message`, and gives them. */
		async send(
			id: string,
			ids: string[],
			message: string,
			letter = firstLetter,
		): Promise<Comment[]> {
			const sent: Comment[] = [];
			const isKept = await each(id, (kept, comment) => {
				if (!ids.includes(comment.id) || comment.version !== letter) return false;
				if (isGone(kept) || !isNew(comment)) return false;
				const now = { in: message };
				kept.sent = now;
				sent.push({ ...comment, sent: now });
				return true;
			});
			return isKept ? sent : [];
		},
		/**
		 * The agent gets the message `message` now, about the version `letter`. Gives the comments in it as
		 * they are by now, with those of that version it has already that were changed since, and those it
		 * has that were deleted. What there is to tell of another version waits for a message about that.
		 */
		async begin(id: string, message: string, letter = firstLetter) {
			const comments: SentComment[] = [];
			const gone: GoneComment[] = [];
			await each(id, (kept, { sent, answer, ...comment }) => {
				if (comment.version !== letter) return false;
				const heard = heardOf(kept);
				if (isDeleted(kept)) {
					if (heard === undefined) return false;
					const { id, on, version, step } = comment;
					gone.push({ id, words: heard, on, version, step, ...(!answer && { undo: true }) });
					tell(kept, { in: message, gone: true });
					return true;
				}
				const isChanged = heard !== undefined && heard !== comment.words;
				const isIn = sent?.in === message || (isChanged && isNew({ sent, answer }));
				if (!isIn || isGone(kept)) return false;
				kept.sent = { in: message, begun: true };
				tell(kept, { in: message, words: comment.words });
				comments.push({
					...comment,
					...(heard !== undefined && (isChanged ? { was: heard } : { again: true })),
				});
				return true;
			});
			return { comments, gone };
		},
		/** Nothing came of that message, so its comments are the person's to send again. */
		release: (id: string, message: string) => giveBack(id, (one) => one === message),
		/** The same for every message but those in `done`, as when the app closed in the middle of one. */
		releaseBut: (id: string, done: string[]) => giveBack(id, (one) => !done.includes(String(one))),
		/**
		 * That message is done: the agent has what it told. Keeps what it said of those still in it. One
		 * it said nothing of stays as sent. It can be settled again, with what its agent says of them once
		 * it has gone on to other versions.
		 */
		settle: (id: string, message: string, answers: Map<string, Answer>) =>
			each(id, (kept, { id: comment, sent, answer: before }) => {
				const told = toldOf(kept);
				const isIn = sent?.in === message && !isDeleted(kept);
				const answer = isIn ? answers.get(comment) : undefined;
				if (told.in !== message) {
					if (!answer || (answer.says === before?.says && answer.done === before.done))
						return false;
					kept.answer = { ...answer, step: answer.step ?? before?.step };
					return true;
				}
				delete kept.told;
				if (told.gone) {
					delete kept.heard;
					// Brought back since, it's one the agent doesn't have.
					if (sent?.begun || before) takeOut(kept);
					return true;
				}
				kept.heard = told.words;
				if (answer) kept.answer = answer;
				return true;
			}),
	};
}
