// A prototype is a folder: versions/1.html, versions/2.html and so on, each a whole page, and
// comments.json beside them. An agent works in its draft folder (draft.ts), where it can leave
// anything, so everything here is read through `own`.
import type { Stats } from 'node:fs';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export type Folder = {
	id: string;
	title: string;
	versions: { number: number; saved: number }[];
	/** When its draft was saved, while that's all there is to see. */
	draft?: number;
	changed: number;
	comments: unknown[];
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

/** A version's HTML, or nothing when it's gone. */
export const readVersion = (root: string, id: string, number: number) =>
	readOwn(root, id, 'versions', `${number}.html`);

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

async function readComments(root: string, id: string): Promise<unknown[]> {
	const text = (await readOwn(root, id, 'comments.json')) ?? '[]';
	try {
		const comments: unknown = JSON.parse(text);
		if (Array.isArray(comments)) return comments;
	} catch {}
	console.warn(`${join(root, id, 'comments.json')} isn't a JSON list, so its comments don't show.`);
	return [];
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
