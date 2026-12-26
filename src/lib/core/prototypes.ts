import { randomBytes } from 'node:crypto';
import { existsSync, watch } from 'node:fs';
import { cp, mkdir, mkdtemp, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { keepComments } from './comments.ts';
import { makeFolder, openDraft, saveDraft, writeWhole } from './draft.ts';
import { type Draw, keepDrawings } from './drawing.ts';
import { type Folder, readDraft, readFolders, readVersion, writeOwn } from './folder.ts';
import type { Prototype } from './types.ts';

/** One save is several events, and a page can be written in parts. */
const settles = 60;

export type Prototypes = Awaited<ReturnType<typeof openPrototypes>>;

/**
 * Reads the prototypes in `root` and follows their changes. A `root` not there yet starts as a copy
 * of `samples`. `draw` takes the comments' pictures; without it they have none.
 */
export async function openPrototypes(root: string, samples: string, draw?: Draw) {
	await begin(root, samples);

	// Each prototype's pages have a key of their own. A page can read its own address, so the key it
	// finds there opens its own versions and nothing else.
	const keys = new Map<string, string>();
	const ids = new Map<string, string>();
	const keyOf = (id: string) => {
		const key = keys.get(id) ?? randomBytes(24).toString('base64url');
		keys.set(id, key);
		ids.set(key, id);
		return key;
	};
	/** Those an agent is at work on, and the version each started from. */
	const working = new Map<string, number | undefined>();
	const shown = ({ id, title, versions, draft, changed, comments }: Folder): Prototype => ({
		id,
		title,
		working: working.has(id),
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

	let timer: ReturnType<typeof setTimeout> | undefined;
	const watcher = watch(root, { recursive: true }, () => {
		clearTimeout(timer);
		timer = setTimeout(refresh, settles);
	});
	watcher.on('error', (error) => console.error('Stopped following the prototypes:', error));

	const drawings = keepDrawings(draw);

	return {
		/** Changes comments. Each change is in the feed by the time it's done. */
		comments: keepComments(root, refresh, drawings.draw),
		/** A prototype's comments as the feed last said them. */
		commentsOf: (id: string) => list.find((one) => one.id === id)?.comments,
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
		/** Every prototype's id. */
		ids: () => list.map(({ id }) => id),
		/** Where a prototype's folder is, or nothing when there's no such prototype. */
		folder: (id: string) => (list.some((one) => one.id === id) ? join(root, id) : undefined),
		/** The number of a prototype's newest version, or nothing before its first. */
		newest,
		/** Makes a new prototype for an agent to work on next, with nothing to see yet, and gives its id. */
		async create(ask: string) {
			const id = await makeFolder(root, ask);
			working.set(id, undefined);
			await refresh();
			return id;
		},
		/**
		 * Opens a prototype's draft for an agent to work in, starting from version `asked`, or from the
		 * newest without one. Gives the draft's folder, the version it starts from and the newest.
		 */
		async work(id: string, asked?: number) {
			await refresh();
			const last = newest(id);
			const from = asked ?? last;
			const { versions = [] } = list.find((one) => one.id === id) ?? {};
			if (from && !versions.some(({ number }) => number === from)) {
				throw new Error(`Version ${from} is gone.`);
			}
			const folder = await openDraft(root, id, from);
			working.set(id, from);
			await refresh();
			return { folder, from, newest: last };
		},
		/** The page being worked on there: where it's served, what it is now, and how to put one back. */
		draft: (id: string) => ({
			path: `/page/${keyOf(id)}/draft`,
			read: () => readDraft(root, id),
			put: (page: string) => writeOwn(root, [id, 'draft', 'index.html'], page),
		}),
		/** Saves `page` as the next version, unless it's the newest already, and gives its number. */
		async addVersion(id: string, page: string) {
			await refresh();
			const last = newest(id) ?? 0;
			if (last && page === (await readVersion(root, id, last))) return last;
			await writeWhole(join(root, id), `versions/${last + 1}.html`, page);
			await refresh();
			return last + 1;
		},
		/** Ends that work. With `save`, a page that changed is the next version, whose number this gives. */
		async rest(id: string, save: boolean) {
			try {
				await refresh();
				return save ? await saveDraft(root, id, newest(id), working.get(id)) : undefined;
			} finally {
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
