import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, watch } from 'node:fs';
import { cp, mkdir, mkdtemp, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { keepComments } from './comments.ts';
import {
	type Finished,
	keepFinished,
	makeFolder,
	openDraft,
	readFinished,
	saveDraft,
	writeWhole,
} from './draft.ts';
import { type Draw, keepDrawings } from './drawing.ts';
import {
	type Folder,
	readAnswers,
	readDraft,
	readFolders,
	readPicture,
	readVersion,
} from './folder.ts';
import type { Comment, Prototype, Trouble } from './types.ts';
import { keepUnsent, unsentFile } from './unsent.ts';

/** One save is several events, and a page can be written in parts. */
const settles = 60;

/** How long a message waits for the pictures of comments written a moment ago, in milliseconds. */
const drawsFor = 5000;
/** The most pictures in one message. Over 20, Claude takes none as large as these can be. */
export const mostPictures = 20;

export type Prototypes = Awaited<ReturnType<typeof openPrototypes>>;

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

	// Each prototype's pages have a key of their own. A page can read its own address, so the key it
	// finds there opens its own versions and nothing else.
	const ids = new Map<string, string>();
	const keyOf = (id: string) => {
		const key = createHmac('sha256', secret).update(id).digest('base64url');
		ids.set(key, id);
		return key;
	};
	/** Those an agent is at work on, the version each started from, and the agent's name. */
	const working = new Map<string, { from?: number; by?: string }>();
	/** Why nothing came of the last message to an agent, or its page wasn't checked to the end, by prototype, until the next. */
	const troubles = new Map<string, Trouble>();
	const shown = ({ id, title, versions, draft, changed, comments }: Folder): Prototype => ({
		id,
		title,
		working: working.has(id),
		by: working.get(id)?.by,
		from: working.get(id)?.from,
		trouble: troubles.get(id),
		changed,
		comments,
		versions: versions.map(({ number, saved }) => ({
			number,
			saved,
			page: `/page/${keyOf(id)}/${number}?saved=${saved}`,
		})),
		// What a turn that was stopped or failed left there is nobody's version.
		draft:
			draft === undefined || !working.has(id)
				? undefined
				: {
						number: 1,
						saved: draft,
						page: `/page/${keyOf(id)}/draft?saved=${draft}`,
					},
	});

	const followers = new Set<(prototypes: string) => void>();
	const read = async () => (await readFolders(root)).map(shown);
	let list = await read();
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
	const newest = (id: string) => list.find((one) => one.id === id)?.versions.at(-1)?.number;
	const isThere = (id: string) => list.some((one) => one.id === id);
	const commentsOf = (id: string) => list.find((one) => one.id === id)?.comments;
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

	const drawings = keepDrawings(draw);
	const comments = keepComments(root, refresh, drawings.draw);
	for (const { id } of list) {
		comments.tidy(id).catch((error) => console.error('Could not tidy the comments:', error));
	}

	return {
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
		/** A version's HTML, or its draft's, by its prototype's key. */
		async page(key: string, version: number | 'draft'): Promise<string | undefined> {
			const id = ids.get(key);
			if (!id) return;
			const page = version === 'draft' ? readDraft(root, id) : readVersion(root, id, version);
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
		/** The number of a prototype's newest version, or nothing before its first. */
		newest,
		/** Makes a new prototype for an agent to work on next, with nothing to see yet, and gives its id. */
		async create(ask: string) {
			const id = await makeFolder(root, ask);
			working.set(id, {});
			await refresh();
			return id;
		},
		/**
		 * Opens a prototype's draft for the agent `by` to work in, from version `asked`, or from the
		 * newest without one. Gives the draft's folder, the version it starts from and the newest.
		 */
		async work(id: string, by: string, asked?: number) {
			await refresh();
			const last = newest(id);
			const from = asked ?? last;
			const { versions = [] } = list.find((one) => one.id === id) ?? {};
			if (from && !versions.some(({ number }) => number === from)) {
				throw new Error(`Version ${from} is gone.`);
			}
			const folder = await openDraft(root, id, from);
			working.set(id, { from, by });
			troubles.delete(id);
			await refresh();
			return { folder, from, newest: last };
		},
		/** What's being made there: where its page is served, what there is now, and how to put it back. */
		draft: (id: string) => ({
			path: `/page/${keyOf(id)}/draft`,
			read: () => readFinished(root, id),
			put: (finished: Finished) => keepFinished(root, id, finished),
		}),
		/**
		 * Saves `page` as the next version, unless it's the newest already, and gives its number.
		 * `unchecked` is what cut its check short.
		 */
		async addVersion(id: string, page: string, unchecked?: Trouble) {
			await refresh();
			const last = newest(id) ?? 0;
			if (last && page === (await readVersion(root, id, last))) return last;
			await writeWhole(join(root, id), `versions/${last + 1}.html`, page);
			if (unchecked) troubles.set(id, { ...unchecked, version: last + 1 });
			await refresh();
			return last + 1;
		},
		/**
		 * Ends that work. With `save`, a page that changed is the next version, whose number this gives.
		 * `settle` keeps what came of it before anyone hears it's over, given that number and what the
		 * agent wrote of the comments. `trouble` is why nothing did, or what
		 * cut its page's check short.
		 */
		async rest(
			id: string,
			save: boolean,
			settle?: (version?: number, answers?: string) => Promise<unknown>,
			trouble?: Trouble,
		) {
			let version: number | undefined;
			try {
				await refresh();
				if (!save) {
					await settle?.();
					return;
				}
				version = await saveDraft(root, id, newest(id), working.get(id)?.from);
				await settle?.(version, await readAnswers(root, id));
				return version;
			} finally {
				// One that was done says only what cut its version's check short.
				if (trouble && !save) troubles.set(id, trouble);
				else if (trouble && version) troubles.set(id, { ...trouble, version });
				working.delete(id);
				await refresh();
			}
		},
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
