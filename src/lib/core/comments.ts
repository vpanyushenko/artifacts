import type { Marked, TakenPage } from '../frame/picture.ts';
import { readComment, readWords } from './comment.ts';
import { commentsFile, isDeleted, readCommentsFile, readOwn, writeOwn } from './folder.ts';
import { placeShape } from './shape.ts';
import type { Comment, NewComment, Rect } from './types.ts';

type DrawPage = (
	page: TakenPage,
	mark: Marked,
	screen: { width: number; height: number },
) => Promise<Uint8Array | undefined>;

type Kept = Record<string, unknown>;

/**
 * What two windows made of a comment at once, which said `was` before. Neither is lost: unless one
 * holds the other, both are there, for the person to put together. One that only took words out of
 * `was` isn't held by one that still has them.
 */
function both(one: string, other: string, was = '') {
	const holds = (all: string, part: string) =>
		all === part || (all.includes(part) && !was.includes(part));
	if (holds(one, other)) return one;
	return holds(other, one) ? other : `${one}\n${other}`;
}

/**
 * Changes the comments kept in the prototypes' folders in `root`. One change at a time, each on the
 * file as it is by then. Each says whether what it changes was there.
 */
export function keepComments(root: string, refresh: () => Promise<void>, draw: DrawPage) {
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
		const text = `${JSON.stringify(comments, null, '\t')}\n`;
		if (!(await writeOwn(root, [id, commentsFile], text))) return false;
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
		delete kept.deleted;
		const there = readWords(kept.words) ?? '';
		const next = there === was ? words : both(there, words, was);
		if (next === there) return;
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
		 * `was` is what it said when the change was begun. Words written for a comment deleted meanwhile
		 * bring it back.
		 */
		edit: (id: string, comment: string, words: string, was?: string) =>
			changeOne(id, comment, (kept) => write(kept, words, was)),
		remove: (id: string, comment: string) =>
			changeOne(id, comment, (kept) => {
				if (!isDeleted(kept)) kept.deleted = now();
			}),
		restore: (id: string, comment: string) =>
			changeOne(id, comment, (kept) => {
				delete kept.deleted;
			}),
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
