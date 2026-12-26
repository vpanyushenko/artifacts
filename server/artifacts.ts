// What stands in front of the app's pages, the same for a built app and for `bun run dev`.
import { join, resolve } from 'node:path';
import { openChats } from '../src/lib/agents/chats.ts';
import { serveChats } from '../src/lib/agents/http.ts';
import { serveComments, serveDrawings } from '../src/lib/core/comment-routes.ts';
import { type Middleware, serveFeed, servePages } from '../src/lib/core/http.ts';
import { openPrototypes } from '../src/lib/core/prototypes.ts';
import type { Browser } from './browser.ts';
import { checkHost, checkOrigin, makeKeys } from './guard.ts';

const samples = resolve(import.meta.dirname, '../samples');

export async function openArtifacts(
	data: string,
	{ key, browser }: { key?: string; browser?: Browser } = {},
) {
	const prototypes = await openPrototypes(join(data, 'prototypes'), samples, browser?.draw);
	const chats = openChats(prototypes, browser?.look);
	const keys = makeKeys(key);
	const steps = [
		checkHost,
		servePages(prototypes),
		serveDrawings(prototypes),
		keys.check,
		checkOrigin,
		serveFeed(prototypes),
		serveComments(prototypes),
		serveChats(chats),
	];
	const inFront: Middleware = (request, response, next) => {
		const take = (at: number): void => {
			const step = steps[at];
			if (step) step(request, response, () => take(at + 1));
			else next();
		};
		take(0);
	};
	const close = () => {
		chats.close();
		prototypes.close();
	};
	return { inFront, link: keys.link, close };
}
