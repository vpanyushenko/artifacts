// A prototype is a folder, and each step of each version in it a whole page: versions/1.html and
// versions/2.html are A's, as they were before there could be more, and versions/B/1.html is B's.
// comments.json is beside them. An agent works in its draft folder (draft.ts), where it can leave
// anything, so everything here is read through `own`, and only draft.ts writes there.
import { randomBytes } from 'node:crypto';
import type { Stats } from 'node:fs';
import { lstat, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { numberOf, readComment } from './comment.ts';
import { byLetter, firstLetter, isLetter } from './letters.ts';
import { type Note, type Notes, notesFile, parseNotes } from './notes.ts';
import type { At, Comment } from './types.ts';

export type FolderVersion = {
	letter: string;
	is?: string;
	/** Oldest first, and never empty. */
	steps: { number: number; saved: number }[];
};

export type Folder = {
	id: string;
	title: string;
	/** By letter. */
	versions: FolderVersion[];
	/** Every letter a version ever had here, those of removed ones too. */
	letters: string[];
	/** When its draft was saved, while that's all there is to see. */
	draft?: number;
	changed: number;
	comments: Comment[];
};

const stepFile = /^([1-9]\d{0,8})\.html$/;

/** Where a version's pages are, from the prototype's folder. */
const pagesOf = (letter: string) => (letter === firstLetter ? ['versions'] : ['versions', letter]);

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

const partName = /^\.[0-9a-f]{24}\.part$/;

/**
 * Where something is made before it's put in its place: right in the prototype's `folder`, where no
 * agent can write, under a name nobody can guess.
 */
export const partIn = (folder: string) => join(folder, `.${randomBytes(12).toString('hex')}.part`);

/** Takes out what's at `path`. One that can't be is only told of: it shows nowhere. */
export const drop = (path: string) =>
	rm(path, { recursive: true, force: true }).catch((error) =>
		console.warn(`Could not take out ${path}:`, error),
	);

/** Takes out what was left as the app was killed. Only before anything is written in `root`. */
export async function dropLeft(root: string) {
	for (const entry of await unlessGone(readdir(root, { withFileTypes: true }), [])) {
		if (!entry.isDirectory()) continue;
		const folder = join(root, entry.name);
		const names = await unlessGone(readdir(folder), []);
		for (const name of names) if (partName.test(name)) await drop(join(folder, name));
		await dropDrafts(folder, await draftNow(root, entry.name));
	}
}

/** Writes a file in the prototype's `folder`, whole or not at all, in place of whatever has its name. */
export async function writeWhole(folder: string, path: string, data: string | Uint8Array) {
	const part = partIn(folder);
	try {
		await writeFile(part, data, { flag: 'wx' });
		await rename(part, join(folder, path));
	} catch (error) {
		await drop(part);
		throw error;
	}
}

/**
 * Writes a file in a prototype's folder, whole or not at all. Nothing, when that folder isn't there
 * or is a link. A link at the file's own place is replaced, never followed. Not for the draft, where
 * a folder on the way can be made a link after it's looked at.
 */
export async function writeOwn(root: string, path: string[], data: string | Uint8Array) {
	const folder = path.slice(0, -1);
	if (!(await own(root, ...folder.slice(0, 1)))?.isDirectory()) return false;
	if (folder.length > 1 && !(await own(root, ...folder))) {
		await mkdir(dirname(join(root, ...path))).catch(() => undefined);
	}
	if (!(await own(root, ...folder))?.isDirectory()) return false;
	const [id = '', ...rest] = path;
	await writeWhole(join(root, id), join(...rest), data);
	return true;
}

/** A step's HTML, or nothing when it's gone. */
export const readStep = (root: string, id: string, { version, step }: At) =>
	readOwn(root, id, ...pagesOf(version), `${step}.html`);

export const writeStep = (root: string, id: string, { version, step }: At, page: string) =>
	writeOwn(root, [id, ...pagesOf(version), `${step}.html`], page);

const plainDraft = 'draft';
const draftName = /^draft-[0-9a-f]{24}$/;

/** Has the name of the draft's folder. It's in the prototype's own folder, where no agent can write. */
export const draftNowFile = 'draft-now';

/**
 * A name for the draft's folder. An agent that runs commands gets a new one for each message: a
 * command it left running can write in the folder of that name, and make it again, for as long as it
 * goes on.
 */
export const draftFor = (runsCommands: boolean) =>
	runsCommands ? `${plainDraft}-${randomBytes(12).toString('hex')}` : plainDraft;

/** The name of the draft's folder now. */
export async function draftNow(root: string, id: string): Promise<string> {
	const name = await readOwn(root, id, draftNowFile);
	return name && draftName.test(name) ? name : plainDraft;
}

/**
 * Takes out every draft in the prototype's `folder` but the one named `now`. Each is moved first: where
 * it is, a command could put a link in place of a folder in it as it's gone through.
 */
export async function dropDrafts(folder: string, now: string) {
	for (const name of await unlessGone(readdir(folder), [])) {
		if (name === now || (name !== plainDraft && !draftName.test(name))) continue;
		const part = partIn(folder);
		await rename(join(folder, name), part).catch(() => undefined);
		await drop(part);
	}
}

/** A file of the draft's, or nothing when there's none. */
export const readInDraft = async (root: string, id: string, name: string) =>
	readOwn(root, id, await draftNow(root, id), name);

/** What the agent wrote of each comment it was sent, as it wrote it. */
export const readAnswers = (root: string, id: string) => readInDraft(root, id, 'answers.json');

/** A comment's picture, or nothing when there's none, or one far too big to be it. */
export async function readPicture(root: string, id: string, comment: string) {
	const path = [id, 'pictures', `${comment}.png`];
	const about = await own(root, ...path);
	if (!about?.isFile() || about.size > 10_000_000) return;
	return unlessGone(readFile(join(root, ...path)), undefined);
}

/** The page an agent is working on, or the one it makes for the new version `letter`, or nothing when there's none yet. */
export const readDraft = (root: string, id: string, letter?: string) =>
	readInDraft(root, id, letter ? `${letter}.html` : 'index.html');

/** The letters of the new versions there's a page of in the draft. */
export async function readDrafted(root: string, id: string): Promise<string[]> {
	const draft = await draftNow(root, id);
	if (!(await own(root, id, draft))?.isDirectory()) return [];
	const names = await unlessGone(readdir(join(root, id, draft)), []);
	const letters = names.map((name) => name.match(/^(.+)\.html$/)?.[1]);
	return letters.filter(isLetter).sort(byLetter);
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

function titleOf(html: string): string | undefined {
	const title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
	return title
		?.replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => entities[name] ?? '')
		.replace(/\s+/g, ' ')
		.trim();
}

export const commentsFile = 'comments.json';

/**
 * Gives each comment the number it's known by from then on. Those kept before they had one get theirs in
 * the order they were made.
 */
function giveNumbers(comments: unknown[]) {
	const taken = new Set(comments.map(numberOf));
	let last = 0;
	for (const one of comments) {
		if (typeof one !== 'object' || one === null) continue;
		const number = numberOf(one);
		if (number) last = Math.max(last, number);
		else {
			do last += 1;
			while (taken.has(last));
			Object.assign(one, { number: last });
		}
	}
}

/** Everything comments.json lists, deleted ones and what isn't a comment too. Undefined when it isn't a list. */
export async function readCommentsFile(root: string, id: string): Promise<unknown[] | undefined> {
	const text = (await readOwn(root, id, commentsFile)) ?? '[]';
	try {
		const comments: unknown = JSON.parse(text);
		if (Array.isArray(comments)) {
			giveNumbers(comments);
			return comments;
		}
	} catch {}
	console.warn(`${join(root, id, commentsFile)} isn't a JSON list, so its comments don't show.`);
}

/** A deleted comment stays in the file for a while, for Undo, with when it was deleted. */
export const isDeleted = (comment: unknown) =>
	typeof comment === 'object' && comment !== null && 'deleted' in comment;

async function readComments(root: string, id: string): Promise<Comment[]> {
	const comments = (await readCommentsFile(root, id)) ?? [];
	return comments
		.filter((comment) => !isDeleted(comment))
		.map(readComment)
		.filter((comment) => comment !== undefined);
}

async function readNotes(root: string, id: string): Promise<Notes> {
	try {
		return parseNotes((await readOwn(root, id, notesFile)) ?? '{}');
	} catch (error) {
		console.warn(
			`${join(root, id, notesFile)} can't be read, so its versions have no names:`,
			error,
		);
		return {};
	}
}

/** One change at a time, each on the file as it is by then. */
let noted: Promise<unknown> = Promise.resolve();

/** Changes what's noted of a version. Gives whether that was kept. */
export function writeNote(root: string, id: string, letter: string, change: (note: Note) => Note) {
	const next = noted.then(async () => {
		const notes = await readNotes(root, id);
		notes[letter] = change(notes[letter] ?? {});
		return writeOwn(root, [id, notesFile], `${JSON.stringify(notes, null, '\t')}\n`);
	});
	noted = next.catch(() => undefined);
	return next;
}

async function readSteps(root: string, id: string, letter: string) {
	const path = pagesOf(letter);
	const steps: FolderVersion['steps'] = [];
	if (!(await own(root, id, ...path))?.isDirectory()) return steps;
	for (const name of await unlessGone(readdir(join(root, id, ...path)), [])) {
		const number = Number(name.match(stepFile)?.[1]);
		if (!number) continue;
		const about = await own(root, id, ...path, name);
		// Empty is a file still being written.
		if (about?.isFile() && about.size) steps.push({ number, saved: about.mtimeMs });
	}
	return steps.sort((a, b) => a.number - b.number);
}

async function readFolder(root: string, id: string): Promise<Folder | undefined> {
	const folder = await own(root, id, 'versions');
	if (!folder?.isDirectory()) return;
	const others = (await unlessGone(readdir(join(root, id, 'versions')), [])).filter(isLetter);
	const all: FolderVersion[] = [];
	const notes = await readNotes(root, id);
	for (const letter of [firstLetter, ...others.filter((one) => one !== firstLetter)].sort(
		byLetter,
	)) {
		const steps = await readSteps(root, id, letter);
		if (steps.length) all.push({ letter, is: notes[letter]?.is, steps });
	}
	const versions = all.filter(({ letter }) => !notes[letter]?.removed);
	const [first] = versions;
	const about = first ? undefined : await own(root, id, await draftNow(root, id), 'index.html');
	const draft = about?.isFile() && about.size ? about.mtimeMs : undefined;
	const newest = first?.steps.at(-1);
	const html = await (first && newest
		? readStep(root, id, { version: first.letter, step: newest.number })
		: readDraft(root, id));
	const saved = versions.flatMap(({ steps }) => steps.at(-1)?.saved ?? []);
	return {
		id,
		title: titleOf(html ?? '') || (first ? id : 'New prototype'),
		versions,
		letters: all.map(({ letter }) => letter),
		draft,
		changed: saved.length ? Math.max(...saved) : (draft ?? folder.mtimeMs),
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
