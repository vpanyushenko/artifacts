// What becomes of a comment once it's sent. What was said on it last goes to the agent in a message, by
// that message's id, and stays in it whatever comes of it. The agent's word on it is its answer; the
// person replies to that, which goes in a message of its own, or resolves the comment. Beside what the
// feed says, the file keeps two things more, so a later change, or that nothing more is wanted, can be
// told as one: with each thing said `heard`, the words the agent had of it in a message that was done,
// and with the comment `told`, what the message it's at tells it. That one counts once the message is
// done, and for nothing if it's stopped, fails or the app closes.
import {
	asSent,
	isWaiting,
	lastOf,
	readAnswer,
	readComment,
	readReply,
	readWords,
} from './comment.ts';
import { isDeleted } from './folder.ts';
import { firstLetter } from './letters.ts';
import type { Answer, Comment, GoneComment, SentComment } from './types.ts';

/** A comment, or a reply to one, as the file has it. */
export type Kept = Record<string, unknown>;
type Change = (id: string, edit: (comments: unknown[]) => boolean) => Promise<boolean>;

/** All that was said on a comment, as the file has that: `saidOn`, to change it there. */
export const keptOn = (kept: Kept): Kept[] => [
	kept,
	...(Array.isArray(kept.replies) ? kept.replies.filter((one) => readReply(one)) : []),
];
export const lastKept = (kept: Kept): Kept => keptOn(kept).at(-1) ?? kept;

/** Nothing, when the agent doesn't have it. A drawing it has can be without words. */
const heardOf = (said: Kept) =>
	typeof said.heard === 'string' ? (readWords(said.heard) ?? '') : undefined;

/** What the message the agent is at tells it: the words `of` what was said, or that nothing more is wanted. */
type Told = { in: string } & ({ of: string; words: string } | { gone: true });
const toldOf = (kept: Kept): { in?: unknown; of?: unknown; words?: unknown; gone?: unknown } =>
	Object(kept.told);
const tell = (kept: Kept, told: Told) => {
	kept.told = told;
};

/** Changed, so it's the person's to send. */
export function takeOut(said: Kept) {
	delete said.sent;
	delete said.answer;
}

/** Whether the agent has it, or may have by the end of its message, and wasn't told that it's gone. */
export const isWithAgent = (kept: Kept) =>
	Boolean(kept.told) || keptOn(kept).some((one) => heardOf(one) !== undefined);

/**
 * Has one that was brought back go again, when its agent was told that nothing more was wanted and had
 * never answered it: it would wait for that forever.
 */
export function askAgain(kept: Kept) {
	const last = lastKept(kept);
	const isLeft = Object(last.sent).begun && !readAnswer(last.answer);
	if (isLeft && !isWithAgent(kept)) takeOut(last);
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
	/** Nothing came of the messages `isOver` picks: what they told is as if it wasn't. */
	const giveBack = (id: string, isOver: (message: unknown) => boolean) =>
		each(id, (kept) => {
			const isTold = 'told' in kept && isOver(toldOf(kept).in);
			if (isTold) delete kept.told;
			const back = keptOn(kept).filter(
				({ sent, answer }) => sent && !readAnswer(answer) && isOver(Object(sent).in),
			);
			for (const one of back) delete one.sent;
			return isTold || back.length > 0;
		});

	/**
	 * What to tell of one the person deleted or resolved: nothing, when the agent doesn't have it, or it's
	 * resolved and was done anyway.
	 */
	function goneOf(kept: Kept, { id, on, version, step }: Comment): GoneComment | undefined {
		const had = keptOn(kept).findLast((one) => heardOf(one) !== undefined);
		const words = had && heardOf(had);
		if (words === undefined) return;
		const answer = readAnswer(had?.answer);
		const it = { id, words, on, version, step };
		if (isDeleted(kept)) return answer ? it : { ...it, undo: true };
		return answer?.done ? undefined : { ...it, resolved: true };
	}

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
				if (isDeleted(kept) || !isWaiting(comment)) return false;
				const now = { in: message };
				lastKept(kept).sent = now;
				lastOf(comment).sent = now;
				sent.push(comment);
				return true;
			});
			return isKept ? sent : [];
		},
		/**
		 * The agent gets the message `message` now, about the version `letter`. Gives the comments in it as
		 * they are by now, with those of that version it has already that were changed since, and those it
		 * has that nothing more is wanted for. What there is to tell of another version waits for a message
		 * about that.
		 */
		async begin(id: string, message: string, letter = firstLetter) {
			const comments: SentComment[] = [];
			const gone: GoneComment[] = [];
			await each(id, (kept, comment) => {
				if (comment.version !== letter) return false;
				if (isDeleted(kept) || comment.resolved) {
					const it = goneOf(kept, comment);
					if (!it) return false;
					gone.push(it);
					tell(kept, { in: message, gone: true });
					return true;
				}
				const last = lastKept(kept);
				const { id: of, words, sent } = lastOf(comment);
				const heard = heardOf(last);
				const isChanged = heard !== undefined && heard !== words;
				if (sent?.in !== message && !(isChanged && isWaiting(comment))) return false;
				last.sent = { in: message, begun: true };
				tell(kept, { in: message, of, words });
				comments.push({ ...asSent(comment), ...(isChanged && { was: heard }) });
				return true;
			});
			return { comments, gone };
		},
		/** Nothing came of that message, so its comments are the person's to send again. */
		release: (id: string, message: string) => giveBack(id, (one) => one === message),
		/** The same for every message but those in `done`, as when the app closed in the middle of one. */
		releaseBut: (id: string, done: string[]) => giveBack(id, (one) => !done.includes(String(one))),
		/**
		 * That message is done: the agent has what it told. Keeps what it said of those still in it, by
		 * comment. One it said nothing of stays as sent. It can be settled again, with what its agent says
		 * of them once it has gone on to other versions.
		 */
		settle: (id: string, message: string, answers: Map<string, Answer>) =>
			each(id, (kept, { id: comment, resolved }) => {
				const told = toldOf(kept);
				const all = keptOn(kept);
				const its = isDeleted(kept)
					? undefined
					: all.find(({ sent }) => Object(sent).in === message);
				const answer = its && answers.get(comment);
				const before = readAnswer(its?.answer);
				if (told.in !== message) {
					if (!answer || (answer.says === before?.says && answer.done === before.done))
						return false;
					its.answer = { ...answer, step: answer.step ?? before?.step };
					return true;
				}
				delete kept.told;
				if (told.gone) {
					for (const one of all) delete one.heard;
					if (!isDeleted(kept) && !resolved) askAgain(kept);
					return true;
				}
				const said = all.find((one) => one.id === told.of) ?? kept;
				said.heard = told.words;
				if (its && answer) its.answer = answer;
				return true;
			}),
	};
}
