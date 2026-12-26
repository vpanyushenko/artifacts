// Where an agent works: the prototype's `draft` folder, and nowhere else. Its page there is
// index.html, which starts as the version it's to change. An agent can leave a link in place of a
// file or of the folder itself, so nothing here is written through one.
import { randomBytes } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readAnswers, readDraft, readVersion, writeOwn } from './folder.ts';

/** Writes the file whole or not at all, in place of whatever has its name. */
export async function writeWhole(folder: string, path: string, text: string) {
	const part = join(folder, `.${randomBytes(6).toString('hex')}.part`);
	try {
		await writeFile(part, text, { flag: 'wx' });
		await rename(part, join(folder, path));
	} catch (error) {
		await rm(part, { force: true });
		throw error;
	}
}

const longest = 40;

/** A folder's name from what was asked for: "A tip calculator, please" is `a-tip-calculator-please`. */
function nameFrom(ask: string) {
	const words = ask
		.normalize('NFKD')
		.toLowerCase()
		.match(/[a-z0-9]+/g);
	let name = '';
	for (const word of words ?? []) {
		if (name.length + word.length >= longest) break;
		name += name ? `-${word}` : word;
	}
	return name || 'prototype';
}

/** Makes a new prototype's folder in `root`, and gives its id. */
export async function makeFolder(root: string, ask: string): Promise<string> {
	const name = nameFrom(ask);
	for (let copy = 1; ; copy++) {
		const id = copy === 1 ? name : `${name}-${copy}`;
		try {
			await mkdir(join(root, id));
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue;
			throw error;
		}
		await mkdir(join(root, id, 'versions'));
		return id;
	}
}

/**
 * Readies the draft: version `from` and nothing else, or nothing at all before there's one. What an
 * earlier turn left there is gone, its links included. Gives the folder's path.
 */
export async function openDraft(root: string, id: string, from?: number): Promise<string> {
	const folder = join(root, id, 'draft');
	await rm(folder, { recursive: true, force: true });
	await mkdir(folder);
	const page = from && (await readVersion(root, id, from));
	if (page) await writeWhole(join(root, id), 'draft/index.html', page);
	return folder;
}

/** Saves the draft as the one after `newest`, if it's no longer version `from`, and gives its number. */
export async function saveDraft(
	root: string,
	id: string,
	newest = 0,
	from?: number,
): Promise<number | undefined> {
	const page = await readDraft(root, id);
	if (!page?.trim() || (from && page === (await readVersion(root, id, from)))) return;
	await writeWhole(join(root, id), `versions/${newest + 1}.html`, page);
	return newest + 1;
}

/** What an agent finished in its draft: the page, and what it wrote then of the comments it was sent. */
export type Finished = { page: string; answers?: string };

/** What's in the draft now. Nothing without a page. */
export async function readFinished(root: string, id: string): Promise<Finished | undefined> {
	const page = await readDraft(root, id);
	if (page?.trim()) return { page, answers: await readAnswers(root, id) };
}

/** Puts it back as the draft, whatever is there by now. */
export async function keepFinished(root: string, id: string, { page, answers }: Finished) {
	await writeOwn(root, [id, 'draft', 'index.html'], page);
	// Answers written since are of a page that's gone now.
	if (answers === (await readAnswers(root, id))) return;
	await writeOwn(root, [id, 'draft', 'answers.json'], answers ?? '[]');
}
