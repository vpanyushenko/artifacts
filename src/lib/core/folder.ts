// A prototype is a folder: versions/1.html, versions/2.html and so on, each a whole page, and
// comments.json beside them.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

export type Folder = {
	id: string;
	title: string;
	versions: { number: number; saved: number }[];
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

export const versionPath = (root: string, id: string, number: number) =>
	join(root, id, 'versions', `${number}.html`);

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

function titleOf(html: string): string | undefined {
	const title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
	return title
		?.replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => entities[name] ?? '')
		.replace(/\s+/g, ' ')
		.trim();
}

async function readComments(file: string): Promise<unknown[]> {
	const text = await unlessGone(readFile(file, 'utf8'), '[]');
	try {
		const comments: unknown = JSON.parse(text);
		if (Array.isArray(comments)) return comments;
	} catch {}
	console.warn(`${file} isn't a JSON list, so its comments don't show.`);
	return [];
}

async function readFolder(root: string, id: string): Promise<Folder | undefined> {
	const files = await unlessGone(readdir(join(root, id, 'versions'), { withFileTypes: true }), []);
	const versions: Folder['versions'] = [];
	for (const file of files) {
		// A link could lead out of the folder, and isn't a file here.
		const number = Number(file.isFile() && file.name.match(versionFile)?.[1]);
		if (!number) continue;
		const about = await unlessGone(stat(versionPath(root, id, number)), undefined);
		// Empty is a file still being written.
		if (about?.size) versions.push({ number, saved: about.mtimeMs });
	}
	versions.sort((a, b) => a.number - b.number);
	const newest = versions.at(-1);
	if (!newest) return;
	const html = await unlessGone(readFile(versionPath(root, id, newest.number), 'utf8'), '');
	return {
		id,
		title: titleOf(html) || id,
		versions,
		comments: await readComments(join(root, id, 'comments.json')),
	};
}

/** Every prototype in `root` with a version to show. */
export async function readFolders(root: string): Promise<Folder[]> {
	const entries = await unlessGone(readdir(root, { withFileTypes: true }), []);
	const ids = entries
		.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
		.map((entry) => entry.name)
		.sort();
	const folders = await Promise.all(ids.map((id) => readFolder(root, id)));
	return folders.filter((folder) => folder !== undefined);
}
