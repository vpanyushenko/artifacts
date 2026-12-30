// Where an agent works: the prototype's draft folder, and nowhere else. Its page there is index.html,
// which starts as the step it's to change. Each new version it makes is a page by its letter, as
// C.html, and so is each other version it's to change, which starts as that one's newest step.
//
// An agent, or a command it left running, can put a link in place of any file or folder there at any
// moment, after it was looked at too. So nothing is written in a draft while it's there: it's made or
// changed as a part, right in the prototype's folder, where no agent can write, and put there whole.
// That's done in one go, with nothing awaited, so the draft is never found missing here.
import { lstatSync, mkdirSync, renameSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
	draftFor,
	draftNow,
	draftNowFile,
	drop,
	dropDrafts,
	own,
	partIn,
	readAnswers,
	readDraft,
	readInDraft,
	readStep,
} from './folder.ts';
import { isLetter } from './letters.ts';
import { readIs } from './notes.ts';
import type { At } from './types.ts';

/** What versions it makes and changes, as its agent wrote that. */
const planFile = 'versions.json';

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

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';

/** Moves what's at `from`, and says whether there was anything. A link moves itself, not what it leads to. */
function move(from: string, to: string): boolean {
	try {
		renameSync(from, to);
		return true;
	} catch (error) {
		if (codeOf(error) === 'ENOENT') return false;
		throw error;
	}
}

/** How often a draft is put in its place when a command keeps making another one there. */
const most = 200;

/** Puts the folder `made` in the draft's place. What was there by now is at a `part` of its own then. */
function place(made: string, draft: string, part: () => string) {
	for (let time = 1; ; time++) {
		move(draft, part());
		try {
			return renameSync(made, draft);
		} catch (error) {
			const isMadeAgain = ['ENOTEMPTY', 'EEXIST', 'ENOTDIR'].includes(codeOf(error));
			if (!isMadeAgain || time === most) throw error;
		}
	}
}

/** Gives `does` new parts in the prototype's `folder`, and takes out those still there once it's over. */
async function withParts(folder: string, does: (part: () => string) => Promise<void>) {
	const parts: string[] = [];
	const part = () => {
		const one = partIn(folder);
		parts.push(one);
		return one;
	};
	try {
		await does(part);
	} finally {
		for (const one of parts) await drop(one);
	}
}

/**
 * Readies the draft: the step `on` as its page, or no page before there's one, and the steps in
 * `others` to read, in a folder of their own. What an earlier turn left there is gone, its links
 * included. Gives the folder's path, which is a new one each time for an agent that `runsCommands`.
 */
export async function openDraft(
	root: string,
	id: string,
	runsCommands: boolean,
	on?: At,
	others: At[] = [],
): Promise<string> {
	const folder = join(root, id);
	const draft = draftFor(runsCommands);
	await withParts(folder, async (part) => {
		const made = part();
		await mkdir(made);
		const page = on && (await readStep(root, id, on));
		if (page) await writeFile(join(made, 'index.html'), page);
		if (others.length) await mkdir(join(made, 'others'));
		for (const other of others) {
			const its = await readStep(root, id, other);
			if (its) await writeFile(join(made, 'others', `${other.version}.html`), its);
		}
		const now = part();
		await writeFile(now, draft, { flag: 'wx' });
		place(made, join(folder, draft), part);
		renameSync(now, join(folder, draftNowFile));
	});
	await dropDrafts(folder, draft);
	return join(folder, draft);
}

/** Writes a file in the draft, for whatever has its name there. The rest of the draft stays. */
async function putInDraft(root: string, id: string, name: string, text: string) {
	if (!(await own(root, id))?.isDirectory()) return;
	const folder = join(root, id);
	const draft = join(folder, await draftNow(root, id));
	await withParts(folder, async (part) => {
		const file = part();
		await writeFile(file, text, { flag: 'wx' });
		let taken = part();
		if (!move(draft, taken) || !lstatSync(taken).isDirectory()) {
			taken = part();
			mkdirSync(taken);
		}
		try {
			move(join(taken, name), part());
			renameSync(file, join(taken, name));
		} finally {
			place(taken, draft, part);
		}
	});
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
	await putInDraft(root, id, letter ? `${letter}.html` : 'index.html', page);
	// Answers written since are of a page that's gone now.
	if (answers === (await readAnswers(root, id))) return;
	await putInDraft(root, id, 'answers.json', answers ?? '[]');
}

/**
 * Readies another version to be changed too: the step `at` is its page in the draft, by its letter, in
 * place of whatever its agent left there.
 */
export async function draftStep(root: string, id: string, at: At) {
	const page = await readStep(root, id, at);
	if (page) await putInDraft(root, id, `${at.version}.html`, page);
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
		all = JSON.parse((await readInDraft(root, id, planFile)) ?? '[]');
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
