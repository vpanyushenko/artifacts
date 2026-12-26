import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Marked, TakenPage } from '../frame/picture.ts';
import { isNew, readComment, readWords } from './comment.ts';
import { commentsFile, isDeleted, own, readCommentsFile, readOwn, writeOwn } from './folder.ts';
import { isWithAgent, keepSent, takeOut } from './sending.ts';
import { isDrawn, placeShape } from './shape.ts';
import type { Comment, NewComment, Rect } from './types.ts';

type DrawPage = (
	page: TakenPage,
	mark: Marked,
	screen: { width: number; height: number },
) => Promise<Uint8Array | undefined>;

type Kept = Record<string, unknown>;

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
	const write = (kept: Kept, words: string, was?: string) => {
		// Words saved for one another window took off the prototype bring it back.
		delete kept.deleted;
		delete kept.closed;
		const there = readWords(kept.words) ?? '';
		const next = there === was ? words : both(there, words, was);
		if (next === there) return;
		const { sent, answer } = readComment(kept) ?? {};
		// The agent has the words it had. One that's still waiting to go to it goes with these.
		if (sent?.begun || answer) takeOut(kept);
		kept.words = next;
		kept.edited = now();
	};

	return {
		/** Sent again, as after an answer that got lost or from two windows, it's still added once. */
		add: (id: string, comment: NewComment) =>
			change(id, (comments) => {
				const { words, ...rest } = comment;
				const made: Comment = { ...rest, words, made: now() };
				const there = comments.find((one) => readComment(one)?.id === comment.id);
				if (there) write(there as Kept, words);
				else comments.push(made);
				return true;
			}),
		/**
		 * `was` is what it said when the change was begun. Words written for a comment deleted or closed
		 * meanwhile bring it back. Only a drawing can be left with none.
		 */
		edit: (id: string, comment: string, words: string, was?: string) =>
			changeOne(id, comment, (kept) => {
				if (words || isDrawn(readComment(kept)?.shape)) write(kept, words, was);
			}),
		remove: (id: string, comment: string) =>
			changeOne(id, comment, (kept) => {
				if (!isDeleted(kept)) kept.deleted = now();
				// Still waiting to go to the agent, it's in that message no more.
				if (!readComment(kept)?.sent?.begun) delete kept.sent;
			}),
		/**
		 * It leaves the prototype, and there's nothing to tell the agent. One that another window just
		 * changed is to send again, so it stays.
		 */
		close: (id: string, comment: string) =>
			changeOne(id, comment, (kept) => {
				const one = readComment(kept);
				if (one && !isNew(one)) kept.closed ??= now();
			}),
		/** Brings back one that was deleted or closed, as it was. */
		restore: (id: string, comment: string) =>
			changeOne(id, comment, (kept) => {
				delete kept.deleted;
				delete kept.closed;
			}),
		/** It's the person's to send again, whatever was said of it. */
		reopen: (id: string, comment: string) =>
			changeOne(id, comment, (kept) => {
				delete kept.deleted;
				delete kept.closed;
				takeOut(kept);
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
