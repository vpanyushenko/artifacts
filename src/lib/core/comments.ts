import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Marked, TakenPage } from '../frame/picture.ts';
import { lastOf, numberOf, readComment, readWords, saidOn } from './comment.ts';
import { commentsFile, isDeleted, own, readCommentsFile, readOwn, writeOwn } from './folder.ts';
import { askAgain, isWithAgent, type Kept, keepSent, lastKept, takeOut } from './sending.ts';
import { isDrawn, placeShape } from './shape.ts';
import type { Comment, NewComment, Rect, Said } from './types.ts';

type DrawPage = (
	page: TakenPage,
	mark: Marked,
	screen: { width: number; height: number },
) => Promise<Uint8Array | undefined>;

/**
 * How long the file has a deleted comment, in milliseconds: longer than any window can bring it back.
 * One the agent has stays until it's been told, too.
 */
const keepsDeleted = 2 * 60 * 60 * 1000;
const isOver = (kept: unknown) =>
	isDeleted(kept) &&
	!isWithAgent(kept as Kept) &&
	Date.parse(String((kept as Kept).deleted)) < Date.now() - keepsDeleted;

/**
 * What two windows made of a comment at once, which said `was` before. Neither is lost: unless one
 * holds the other, both are there, for the person to put together. One that only took words out of
 * `was` isn't held by one that still has them.
 */
function both(one: string, other: string, was = '') {
	const holds = (all: string, part: string) =>
		all === part || (all.includes(part) && !was.includes(part));
	if (holds(one, other)) return one;
	return holds(other, one) ? other : [one, other].filter(Boolean).join('\n');
}

/**
 * Changes the comments kept in the prototypes' folders in `root`. One change at a time, each on the
 * file as it is by then. Each says whether what it changes was there.
 */
export function keepComments(root: string, refresh: () => Promise<void>, draw: DrawPage) {
	const removePicture = async (id: string, comment = '') => {
		const path = [id, 'pictures', `${comment}.png`];
		if ((await own(root, ...path))?.isFile()) await rm(join(root, ...path), { force: true });
	};
	let last: Promise<unknown> = Promise.resolve();
	const rewrite = async (id: string, edit: (comments: unknown[]) => boolean) => {
		let comments = await readCommentsFile(root, id);
		if (!comments) {
			// Kept beside it: someone's comments may still be read out of it.
			const broken = (await readOwn(root, id, commentsFile)) ?? '';
			await writeOwn(root, [id, `comments.broken-${Date.now()}.json`], broken);
			comments = [];
		}
		if (!edit(comments)) return false;
		const over = comments.filter(isOver);
		const left = comments.filter((one) => !over.includes(one));
		const text = `${JSON.stringify(left, null, '\t')}\n`;
		if (!(await writeOwn(root, [id, commentsFile], text))) return false;
		for (const one of over) await removePicture(id, readComment(one)?.id);
		await refresh();
		return true;
	};
	const change = (id: string, edit: (comments: unknown[]) => boolean) => {
		const next = last.then(() => rewrite(id, edit));
		last = next.catch(() => undefined);
		return next;
	};
	const changeOne = (id: string, comment: string, edit: (kept: Kept) => void) =>
		change(id, (comments) => {
			const kept = comments.find((one) => readComment(one)?.id === comment);
			if (kept) edit(kept as Kept);
			return Boolean(kept);
		});
	const now = () => new Date().toISOString();
	/** Still waiting to go to the agent, it's in that message no more. */
	const leaveMessage = (kept: Kept) => {
		const last = lastKept(kept);
		if (!Object(last.sent).begun && !last.answer) delete last.sent;
	};
	const bringBack = (kept: Kept) => {
		for (const how of ['deleted', 'resolved', 'closed']) delete kept[how];
	};
	/** Has what was said last say `words`, which said `was` when that was begun. */
	const write = (kept: Kept, words: string, was?: string) => {
		// Words saved for one another window took off the prototype bring it back.
		bringBack(kept);
		const last = lastKept(kept);
		const there = readWords(last.words) ?? '';
		const next = there === was ? words : both(there, words, was);
		if (next === there) return;
		const comment = readComment(kept);
		const { sent, answer } = comment ? lastOf(comment) : {};
		// The agent has the words it had. One that's still waiting to go to it goes with these.
		if (sent?.begun || answer) takeOut(last);
		// Whichever step it was made for, once that was answered it's for the newest.
		if (answer) delete kept.newest;
		last.words = next;
		last.edited = now();
	};

	return {
		/** Sent again, as after an answer that got lost or from two windows, it's still added once. */
		add: (id: string, comment: NewComment) =>
			change(id, (comments) => {
				const { words, ...rest } = comment;
				const there = comments.find((one) => readComment(one)?.id === comment.id);
				const number = 1 + Math.max(0, ...comments.map((one) => numberOf(one) ?? 0));
				const made: Comment = { ...rest, words, number, made: now() };
				if (!there) comments.push(made);
				// Once there's a reply, what it was made with was heard long ago.
				else if (!readComment(there)?.replies) write(there as Kept, words);
				return true;
			}),
		/**
		 * Changes what was said last on it. `was` is what that said when the change was begun. Words written
		 * for a comment deleted or resolved meanwhile bring it back. Only a drawing can be left with none.
		 */
		edit: (id: string, comment: string, words: string, was?: string) =>
			changeOne(id, comment, (kept) => {
				const { replies, shape } = readComment(kept) ?? {};
				if (words || (!replies && isDrawn(shape))) write(kept, words, was);
			}),
		/**
		 * Goes on with it, which opens it again when it was resolved. Sent again, or from two windows, a
		 * reply is still added once. Where what was said before is still to go, it's more of that. Whichever
		 * step the comment was made for, from then on it's for the newest, where a reply is written.
		 */
		reply: (id: string, comment: string, { id: reply, words }: Pick<Said, 'id' | 'words'>) =>
			changeOne(id, comment, (kept) => {
				const its = readComment(kept);
				if (!its) return;
				const { id: last, words: before, sent, answer } = lastOf(its);
				if (last === reply) return write(kept, words);
				if (saidOn(its).some((one) => one.id === reply)) return;
				bringBack(kept);
				delete kept.newest;
				if (!sent?.begun && !answer) {
					const isThere = `\n${before}`.endsWith(`\n${words}`);
					if (!isThere) write(kept, [before, words].filter(Boolean).join('\n'), before);
					return;
				}
				const said: Said = { id: reply, words, made: now() };
				kept.replies = [...(Array.isArray(kept.replies) ? kept.replies : []), said];
			}),
		remove: (id: string, comment: string) =>
			changeOne(id, comment, (kept) => {
				if (!isDeleted(kept)) kept.deleted = now();
				leaveMessage(kept);
			}),
		/** The person is done with it, whatever was said of it: it leaves the prototype. */
		resolve: (id: string, comment: string) =>
			changeOne(id, comment, (kept) => {
				if (!readComment(kept)?.resolved) kept.resolved = now();
				leaveMessage(kept);
			}),
		/** Brings back one that was `deleted`, still resolved if it was that before, or one that was `resolved`. */
		restore: (id: string, comment: string, was: 'deleted' | 'resolved') =>
			changeOne(id, comment, (kept) => {
				if (was === 'deleted') delete kept.deleted;
				else bringBack(kept);
				if (!readComment(kept)?.resolved) askAgain(kept);
			}),
		/** Takes out what was deleted long ago, with its picture, as each change does too. */
		async tidy(id: string) {
			if ((await readCommentsFile(root, id))?.some(isOver)) await change(id, () => true);
		},
		/** What's sent to the agent, and what it says of each. */
		sent: keepSent(change),
		/** Draws a comment's picture from the page it was made on, with what it's on at `over`. */
		async picture(id: string, comment: string, page: TakenPage, over: Rect) {
			const found = (await readCommentsFile(root, id))
				?.map(readComment)
				.find((one) => one?.id === comment);
			if (!found) return false;
			const png = await draw(page, placeShape(found.shape, over), found.size);
			const path = ['pictures', `${comment}.png`];
			// Nothing here draws, as with no app running.
			if (!png) return true;
			if (!(await writeOwn(root, [id, ...path], png))) return false;
			return changeOne(id, comment, (kept) => {
				kept.picture = path.join('/');
			});
		},
	};
}
