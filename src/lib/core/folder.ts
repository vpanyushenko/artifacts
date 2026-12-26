// A prototype is a folder: versions/1.html, versions/2.html and so on, each a whole page, and
// comments.json beside them. An agent works in its draft folder (draft.ts), where it can leave
// anything, so everything here is read through `own`.
import type { Stats } from 'node:fs';
import { lstat, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { readComment } from './comment.ts';
import type { Comment } from './types.ts';

export type Folder = {
	id: string;
	title: string;
	versions: { number: number; saved: number }[];
	/** When its draft was saved, while that's all there is to see. */
	draft?: number;
	changed: number;
	comments: Comment[];
};

const versionFile = /^([1-9]\d{0,8})\.html$/;

/** What `read` gives, or `none` when the file or folder it reads is gone. */
async function unlessGone<T, None>(read: Promise<T>, none: None): Promise<T | None> {
	try {
		return await read;
	} catch (error) {
		const { code } = error as NodeJS.ErrnoException;
		if (code === 'ENOENT' || code === 'ENOTDIR') return none;
		throw error;
	}
}

/** What's at `path` in `root`. Nothing, when it or a folder on the way is a link: that could lead out. */
export async function own(root: string, ...path: string[]): Promise<Stats | undefined> {
	let at = root;
	let about: Stats | undefined;
	for (const part of path) {
		at = join(at, part);
		about = await unlessGone(lstat(at), undefined);
		if (!about || about.isSymbolicLink()) return;
	}
	return about;
}

export async function readOwn(root: string, ...path: string[]): Promise<string | undefined> {
	if (!(await own(root, ...path))?.isFile()) return;
	return unlessGone(readFile(join(root, ...path), 'utf8'), undefined);
}

/**
 * Writes a file in a prototype's folder, whole or not at all. Nothing, when that folder isn't there
 * or is a link. A link at the file's own place is replaced, never followed.
 */
export async function writeOwn(root: string, path: string[], data: string | Uint8Array) {
	const folder = path.slice(0, -1);
	if (!(await own(root, ...folder.slice(0, 1)))?.isDirectory()) return false;
	const file = join(root, ...path);
	if (folder.length > 1 && !(await own(root, ...folder))) {
		await mkdir(dirname(file)).catch(() => undefined);
	}
	if (!(await own(root, ...folder))?.isDirectory()) return false;
	const part = `${file}.${process.pid}.part`;
	await writeFile(part, data, { flag: 'w' });
	await rename(part, file);
	return true;
}

/** A version's HTML, or nothing when it's gone. */
export const readVersion = (root: string, id: string, number: number) =>
	readOwn(root, id, 'versions', `${number}.html`);

/** What the agent wrote of each comment it was sent, as it wrote it. */
export const readAnswers = (root: string, id: string) => readOwn(root, id, 'draft', 'answers.json');

/** A comment's picture, or nothing when there's none, or one far too big to be it. */
export async function readPicture(root: string, id: string, comment: string) {
	const path = [id, 'pictures', `${comment}.png`];
	const about = await own(root, ...path);
	if (!about?.isFile() || about.size > 10_000_000) return;
	return unlessGone(readFile(join(root, ...path)), undefined);
}

/** The page an agent is working on, or nothing when there's none yet. */
export const readDraft = (root: string, id: string) => readOwn(root, id, 'draft', 'index.html');

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

function titleOf(html: string): string | undefined {
	const title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
	return title
		?.replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => entities[name] ?? '')
		.replace(/\s+/g, ' ')
		.trim();
}

export const commentsFile = 'comments.json';

/** Everything comments.json lists, deleted ones and what isn't a comment too. Undefined when it isn't a list. */
export async function readCommentsFile(root: string, id: string): Promise<unknown[] | undefined> {
	const text = (await readOwn(root, id, commentsFile)) ?? '[]';
	try {
		const comments: unknown = JSON.parse(text);
		if (Array.isArray(comments)) return comments;
	} catch {}
	console.warn(`${join(root, id, commentsFile)} isn't a JSON list, so its comments don't show.`);
}

/** A deleted comment stays in the file for a while, for Undo, with when it was deleted. */
export const isDeleted = (comment: unknown) =>
	typeof comment === 'object' && comment !== null && 'deleted' in comment;

/** Whether it no longer shows: one that's closed stays in the file too, to reopen. */
export const isGone = (comment: unknown) =>
	isDeleted(comment) || (typeof comment === 'object' && comment !== null && 'closed' in comment);

async function readComments(root: string, id: string): Promise<Comment[]> {
	const comments = (await readCommentsFile(root, id)) ?? [];
	return comments
		.filter((comment) => !isGone(comment))
		.map(readComment)
		.filter((comment) => comment !== undefined);
}

async function readFolder(root: string, id: string): Promise<Folder | undefined> {
	const folder = await own(root, id, 'versions');
	if (!folder?.isDirectory()) return;
	const versions: Folder['versions'] = [];
	for (const name of await unlessGone(readdir(join(root, id, 'versions')), [])) {
		const number = Number(name.match(versionFile)?.[1]);
		if (!number) continue;
		const about = await own(root, id, 'versions', name);
		// Empty is a file still being written.
		if (about?.isFile() && about.size) versions.push({ number, saved: about.mtimeMs });
	}
	versions.sort((a, b) => a.number - b.number);
	const newest = versions.at(-1);
	const about = newest ? undefined : await own(root, id, 'draft', 'index.html');
	const draft = about?.isFile() && about.size ? about.mtimeMs : undefined;
	const html = await (newest ? readVersion(root, id, newest.number) : readDraft(root, id));
	return {
		id,
		title: titleOf(html ?? '') || (newest ? id : 'New prototype'),
		versions,
		draft,
		changed: newest?.saved ?? draft ?? folder.mtimeMs,
		comments: await readComments(root, id),
	};
}

/** Every prototype in `root`, one whose first version is still to come included. */
export async function readFolders(root: string): Promise<Folder[]> {
	const entries = await unlessGone(readdir(root, { withFileTypes: true }), []);
	const ids = entries
		.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
		.map((entry) => entry.name)
		.sort();
	const folders = await Promise.all(ids.map((id) => readFolder(root, id)));
	return folders.filter((folder) => folder !== undefined);
}
