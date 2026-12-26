import { randomBytes } from 'node:crypto';
import { existsSync, watch } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { type Folder, readFolders, versionPath } from './folder.ts';
import type { Prototype } from './types.ts';

/** One save is several events, and a page can be written in parts. */
const settles = 60;

export type Prototypes = Awaited<ReturnType<typeof openPrototypes>>;

/** Reads the prototypes in `root` and follows their changes. A `root` not there yet starts as a copy of `samples`. */
export async function openPrototypes(root: string, samples: string) {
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
	const shown = ({ id, title, versions, comments }: Folder): Prototype => ({
		id,
		title,
		comments,
		versions: versions.map(({ number, saved }) => ({
			number,
			saved,
			page: `/page/${keyOf(id)}/${number}?saved=${saved}`,
		})),
	});

	const followers = new Set<(prototypes: string) => void>();
	const read = async () => JSON.stringify((await readFolders(root)).map(shown));
	let now = await read();
	let reading = Promise.resolve();
	const refresh = () => {
		reading = reading.then(async () => {
			try {
				const next = await read();
				if (next === now) return;
				now = next;
				for (const follower of followers) follower(now);
			} catch (error) {
				console.error('Could not read the prototypes:', error);
			}
		});
	};

	let timer: ReturnType<typeof setTimeout> | undefined;
	const watcher = watch(root, { recursive: true }, () => {
		clearTimeout(timer);
		timer = setTimeout(refresh, settles);
	});
	watcher.on('error', (error) => console.error('Stopped following the prototypes:', error));

	return {
		/** Calls `follower` with every prototype, as JSON, now and after each change, until the function it gives back is called. */
		follow(follower: (prototypes: string) => void) {
			followers.add(follower);
			follower(now);
			// In case the watcher missed something, as after the Mac slept.
			refresh();
			return () => followers.delete(follower);
		},
		/** A version's HTML, by its prototype's key. */
		async page(key: string, version: number): Promise<string | undefined> {
			const id = ids.get(key);
			if (!id) return;
			return readFile(versionPath(root, id, version), 'utf8').catch(() => undefined);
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
