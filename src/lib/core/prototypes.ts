import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, watch } from 'node:fs';
import { cp, mkdir, mkdtemp, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { olderOf } from './comment.ts';
import { keepComments } from './comments.ts';
import { makeFolder } from './draft.ts';
import { type Draw, keepDrawings } from './drawing.ts';
import {
	dropParts,
	type Folder,
	readDraft,
	readFolders,
	readPicture,
	readStep,
	writeNote,
} from './folder.ts';
import type { At, Comment, Prototype } from './types.ts';
import { keepUnsent, unsentFile } from './unsent.ts';
import { keepWork } from './work.ts';

/** One save is several events, and a page can be written in parts. */
const settles = 60;

/** How long a message waits for the pictures of comments written a moment ago, in milliseconds. */
const drawsFor = 5000;
/** The most pictures in one message. Over 20, Claude takes none as large as these can be. */
export const mostPictures = 20;

export type Prototypes = Awaited<ReturnType<typeof openPrototypes>>;

/** Why a version can't be removed: it's gone, it's the only one, or an agent is changing it. */
export type Refused = 'gone' | 'alone' | 'busy';

/**
 * Reads the prototypes in `root` and follows their changes. A `root` not there yet starts as a copy
 * of `samples`. `draw` takes the comments' pictures; without it they have none. With the same
 * `secret` as the last time, their pages are where they were.
 */
export async function openPrototypes(
	root: string,
	samples: string,
	{ draw, secret = randomBytes(24).toString('base64url') }: { draw?: Draw; secret?: string } = {},
) {
	await begin(root, samples);
	await dropParts(root);

	// Each prototype's pages have a key of their own. A page can read its own address, so the key it
	// finds there opens its own versions and nothing else.
	const ids = new Map<string, string>();
	const keyOf = (id: string) => {
		const key = createHmac('sha256', secret).update(id).digest('base64url');
		ids.set(key, id);
		return key;
	};

	let list: Prototype[] = [];
	/** Every letter a version of each prototype ever had. */
	const letters = new Map<string, string[]>();
	const find = (id: string) => list.find((one) => one.id === id);
	const versionsOf = (id: string) => find(id)?.versions ?? [];
	const lettersOf = (id: string) => letters.get(id) ?? [];
	/** The newest step of a version, or without a letter of the first. Nothing when it's gone. */
	const newest = (id: string, letter?: string): At | undefined => {
		const [first] = versionsOf(id);
		const version = letter ? versionsOf(id).find((one) => one.letter === letter) : first;
		const step = version?.steps.at(-1)?.number;
		return version && step ? { version: version.letter, step } : undefined;
	};
	const work = keepWork({
		root,
		keyOf,
		versionsOf,
		lettersOf,
		newest,
		refresh: () => refresh(),
	});

	const shown = ({ id, title, versions, draft, changed, comments }: Folder): Prototype => ({
		id,
		title,
		...work.now(id),
		changed,
		comments,
		versions: versions.map(({ letter, is, steps }) => ({
			letter,
			is,
			steps: steps.map(({ number, saved }) => ({
				number,
				saved,
				page: `/page/${keyOf(id)}/${letter}${number}?saved=${saved}`,
				...work.storyOf(id, { version: letter, step: number }),
				...(number === 1 && is && { asked: is }),
			})),
		})),
		// What a turn that was stopped or failed left there is nobody's version.
		draft:
			draft === undefined || !work.now(id).working
				? undefined
				: {
						number: 1,
						saved: draft,
						page: `/page/${keyOf(id)}/draft?saved=${draft}`,
					},
	});

	const followers = new Set<(prototypes: string) => void>();
	const read = async () => {
		const folders = await readFolders(root);
		for (const one of folders) letters.set(one.id, one.letters);
		return folders.map(shown);
	};
	list = await read();
	let now = JSON.stringify(list);
	let reading = Promise.resolve();
	const refresh = () => {
		reading = reading.then(async () => {
			try {
				list = await read();
				const next = JSON.stringify(list);
				if (next === now) return;
				now = next;
				for (const follower of followers) follower(now);
			} catch (error) {
				console.error('Could not read the prototypes:', error);
			}
		});
		return reading;
	};
	const isThere = (id: string) => find(id) !== undefined;
	const commentsOf = (id: string) => find(id)?.comments;
	const unsent = await keepUnsent(
		root,
		list.map(({ id }) => id),
		isThere,
	);

	let timer: ReturnType<typeof setTimeout> | undefined;
	const watcher = watch(root, { recursive: true }, (_, name) => {
		// It has a feed of its own, and changes as someone types.
		if (name?.includes(unsentFile)) return;
		clearTimeout(timer);
		timer = setTimeout(refresh, settles);
	});
	watcher.on('error', (error) => console.error('Stopped following the prototypes:', error));

	/** One at a time: a version isn't removed as an agent begins on it, nor the last two at once. */
	let turns: Promise<unknown> = Promise.resolve();
	const inTurn = <T>(does: () => Promise<T>): Promise<T> => {
		const next = turns.then(does);
		turns = next.catch(() => undefined);
		return next;
	};

	const drawings = keepDrawings(draw);
	const comments = keepComments(root, refresh, drawings.draw);
	for (const { id } of list) {
		comments.tidy(id).catch((error) => console.error('Could not tidy the comments:', error));
	}

	return {
		...work.does,
		work: (...what: Parameters<typeof work.does.work>) => inTurn(() => work.does.work(...what)),
		change: (id: string, letter: string) => inTurn(() => work.does.change(id, letter)),
		/** Changes comments. Each change is in the feed by the time it's done. */
		comments,
		/** What's being written and isn't sent. */
		unsent,
		/** A prototype's comments as the feed last said them. */
		commentsOf,
		/** A page to take a picture of, by its key. */
		drawing: drawings.page,
		/** Calls `follower` with every prototype, as JSON, now and after each change, until the function it gives back is called. */
		follow(follower: (prototypes: string) => void) {
			followers.add(follower);
			follower(now);
			// In case the watcher missed something, as after the Mac slept.
			refresh();
			return () => followers.delete(follower);
		},
		/** A step's HTML, or the draft's, or a new version's `drafted` there, by its prototype's key. */
		async page(key: string, which: At | { drafted?: string }): Promise<string | undefined> {
			const id = ids.get(key);
			if (!id) return;
			const page = 'step' in which ? readStep(root, id, which) : readDraft(root, id, which.drafted);
			return page.catch(() => undefined);
		},
		/** The PNGs of those of the comments `ids` that have one, by comment. */
		async pictures(id: string, ids: string[]) {
			const isLate = (one: Comment) =>
				ids.includes(one.id) && !one.picture && Date.parse(one.made) > Date.now() - 4 * drawsFor;
			const until = Date.now() + drawsFor;
			while (draw && Date.now() < until && commentsOf(id)?.some(isLate)) {
				await new Promise((done) => setTimeout(done, 100));
			}
			const found = new Map<string, Uint8Array>();
			for (const one of ids) {
				if (found.size === mostPictures) break;
				const picture = await readPicture(root, id, one);
				if (picture) found.set(one, picture);
			}
			return found;
		},
		/** Every prototype's id. */
		ids: () => list.map(({ id }) => id),
		/** Where a prototype's folder is, or nothing when there's no such prototype. */
		folder: (id: string) => (isThere(id) ? join(root, id) : undefined),
		newest,
		/** The older step a comment is for, or nothing for its version's newest. */
		olderFor(id: string, comment: Comment) {
			const its = versionsOf(id).find(({ letter }) => letter === comment.version);
			return olderOf(comment, its?.steps ?? []);
		},
		/** Makes a new prototype for an agent to work on next, with nothing to see yet, and gives its id. */
		async create(ask: string) {
			const id = await makeFolder(root, ask);
			work.begin(id);
			await refresh();
			return id;
		},
		/**
		 * Takes a version off its prototype, or brings it back as it was: its pages and its comments stay
		 * where they are. Gives why not, when it can't be.
		 */
		remove: (id: string, letter: string, removed: boolean) =>
			inTurn(async (): Promise<Refused | undefined> => {
				await refresh();
				if (!lettersOf(id).includes(letter)) return 'gone';
				const there = versionsOf(id).map((one) => one.letter);
				if (removed !== there.includes(letter)) return;
				if (removed && there.length === 1) return 'alone';
				if (removed && work.on(id) === letter) return 'busy';
				const at = removed ? new Date().toISOString() : undefined;
				const isKept = await writeNote(root, id, letter, (note) => ({ ...note, removed: at }));
				await refresh();
				return isKept ? undefined : 'gone';
			}),
		close() {
			clearTimeout(timer);
			watcher.close();
		},
	};
}

/** Copied beside it first, so a copy cut short is never taken for the whole. */
async function begin(root: string, samples: string) {
	if (existsSync(root)) return;
	await mkdir(dirname(root), { recursive: true });
	const copy = await mkdtemp(`${root}.new-`);
	await cp(samples, copy, { recursive: true });
	await rename(copy, root);
}
