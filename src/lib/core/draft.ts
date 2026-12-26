// Where an agent works: the prototype's `draft` folder, and nowhere else. Its page there is
// index.html, which starts as the step it's to change. Each new version it makes is a page by its
// letter, as C.html, and so is each other version it's to change, which starts as that one's newest
// step. An agent can leave a link in place of a file or of the folder itself, so nothing here is
// written through one.
import { randomBytes } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readAnswers, readDraft, readOwn, readStep, writeOwn } from './folder.ts';
import { isLetter } from './letters.ts';
import { readIs } from './notes.ts';
import type { At } from './types.ts';

/** What versions it makes and changes, as its agent wrote that. */
const planFile = 'versions.json';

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
 * Readies the draft: the step `on` as its page, or no page before there's one, and the steps in
 * `others` to read, in a folder of their own. What an earlier turn left there is gone, its links
 * included. Gives the folder's path.
 */
export async function openDraft(
	root: string,
	id: string,
	on?: At,
	others: At[] = [],
): Promise<string> {
	const folder = join(root, id, 'draft');
	await rm(folder, { recursive: true, force: true });
	await mkdir(folder);
	const page = on && (await readStep(root, id, on));
	if (page) await writeWhole(folder, 'index.html', page);
	if (others.length) await mkdir(join(folder, 'others'));
	for (const other of others) {
		const its = await readStep(root, id, other);
		if (its) await writeWhole(folder, `others/${other.version}.html`, its);
	}
	return folder;
}

/** What an agent finished in its draft: a page, and what it wrote then of the comments it was sent. */
export type Finished = { page: string; answers?: string };

/** What's in the draft now, of the version `letter` when that's a new one. Nothing without a page. */
export async function readFinished(
	root: string,
	id: string,
	letter?: string,
): Promise<Finished | undefined> {
	const page = await readDraft(root, id, letter);
	if (page?.trim()) return { page, answers: await readAnswers(root, id) };
}

/** Puts it back as the draft, whatever is there by now. */
export async function keepFinished(
	root: string,
	id: string,
	{ page, answers }: Finished,
	letter?: string,
) {
	await writeOwn(root, [id, 'draft', letter ? `${letter}.html` : 'index.html'], page);
	// Answers written since are of a page that's gone now.
	if (answers === (await readAnswers(root, id))) return;
	await writeOwn(root, [id, 'draft', 'answers.json'], answers ?? '[]');
}

/**
 * Readies another version to be changed too: the step `at` is its page in the draft, by its letter, in
 * place of whatever its agent left there.
 */
export async function draftStep(root: string, id: string, at: At) {
	const page = await readStep(root, id, at);
	if (page) await writeOwn(root, [id, 'draft', `${at.version}.html`], page);
}

/**
 * What an agent is to make: a new version, by its letter and what it is in a few words, or when it
 * `changes` one there is, that one's next step.
 */
export type Planned = { letter: string; is?: string; changes?: boolean };

/**
 * What an agent said it makes, in its order, each version once. One it changes is among `used`, every
 * letter a version ever had there: a change to one that never was is nothing to make.
 */
export async function readPlan(root: string, id: string, used: string[]): Promise<Planned[]> {
	let all: unknown;
	try {
		all = JSON.parse((await readOwn(root, id, 'draft', planFile)) ?? '[]');
	} catch {
		return [];
	}
	const plan = new Map<string, Planned>();
	for (const one of Array.isArray(all) ? all : []) {
		const { version, is, change } = Object(one);
		if (!isLetter(version) || plan.has(version)) continue;
		const isThere = used.includes(version);
		if (change === true && !isThere) continue;
		// Only a new one is given its few words, so one without them is a change where it can be.
		const changes = isThere && (change === true || is === undefined);
		plan.set(version, { letter: version, is: readIs(is), changes });
	}
	return [...plan.values()];
}
