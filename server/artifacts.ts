// What stands in front of the app's pages, the same for a built app and for `bun run dev`.
import type { RequestListener } from 'node:http';
import { join, resolve } from 'node:path';
import { openChats } from '../src/lib/agents/chats.ts';
import { openGoings } from '../src/lib/agents/going.ts';
import { serveGoing } from '../src/lib/agents/going-route.ts';
import { serveChats } from '../src/lib/agents/http.ts';
import { serveComments, serveDrawings } from '../src/lib/core/comment-routes.ts';
import { serveFeed, servePages } from '../src/lib/core/http.ts';
import { openPrototypes } from '../src/lib/core/prototypes.ts';
import { openStepPictures } from '../src/lib/core/step-pictures.ts';
import { serveUnsent } from '../src/lib/core/unsent.ts';
import { serveVersions } from '../src/lib/core/version-routes.ts';
import type { Browser } from './browser.ts';
import { checkHost, checkOrigin, inTurn, makeKeys } from './guard.ts';
import { openKept } from './kept.ts';
import { openPhones, servePhones } from './phones.ts';

const samples = resolve(import.meta.dirname, '../samples');

/** `pages` serves the app's own pages to phones, when they're let in. Without it they can't be. */
export async function openArtifacts(
	data: string,
	{ draw, look }: Partial<Browser> = {},
	pages?: RequestListener,
) {
	const kept = openKept(data);
	const { secret } = kept;
	const prototypes = await openPrototypes(join(data, 'prototypes'), samples, { draw, secret });
	const chats = openChats(prototypes, look);
	const goings = await openGoings(prototypes, chats, kept);
	const stepPictures = await openStepPictures(join(data, 'step-pictures'), prototypes, draw);
	const isThere = (id: string) => prototypes.folder(id) !== undefined;
	const keys = makeKeys(kept);
	/** What shows a prototype and takes comments on it, wherever that's done, with a `chat` or without. */
	const view = (chat: boolean) => [
		serveFeed(prototypes, goings, { chat }),
		serveComments(prototypes),
		stepPictures.servePictures,
		serveVersions(prototypes),
		serveUnsent(prototypes, { chat }),
		serveGoing(goings, isThere, { chat }),
	];
	// A phone needs its key for a prototype's page as well: an old address opens nothing there.
	const phones = openPhones([servePages(prototypes), ...view(false)], pages);
	const inFront = inTurn([
		checkHost,
		servePages(prototypes),
		serveDrawings(prototypes),
		stepPictures.serveDrawing,
		keys.check,
		checkOrigin,
		servePhones(phones),
		...view(true),
		serveChats(chats),
	]);
	const close = async () => {
		await phones.off();
		goings.close();
		chats.close();
		stepPictures.close();
		prototypes.close();
	};
	/** A link to `origin`, with a key of its own. */
	const link = (origin: string) => `${origin}/?key=${kept.newKey()}`;
	return { inFront, kept, link, close };
}
