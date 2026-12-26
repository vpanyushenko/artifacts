// What stands in front of the app's pages, the same for a built app and for `bun run dev`.
import { join, resolve } from 'node:path';
import { openChats } from '../src/lib/agents/chats.ts';
import { serveChats } from '../src/lib/agents/http.ts';
import { serveSend } from '../src/lib/agents/send-route.ts';
import { serveComments, serveDrawings } from '../src/lib/core/comment-routes.ts';
import { type Middleware, serveFeed, servePages } from '../src/lib/core/http.ts';
import { openPrototypes } from '../src/lib/core/prototypes.ts';
import { serveUnsent } from '../src/lib/core/unsent.ts';
import { serveVersions } from '../src/lib/core/version-routes.ts';
import type { Browser } from './browser.ts';
import { checkHost, checkOrigin, makeKeys } from './guard.ts';
import { openKept } from './kept.ts';

const samples = resolve(import.meta.dirname, '../samples');

export async function openArtifacts(data: string, { draw, look }: Partial<Browser> = {}) {
	const kept = openKept(data);
	const { secret } = kept;
	const prototypes = await openPrototypes(join(data, 'prototypes'), samples, { draw, secret });
	const chats = openChats(prototypes, look);
	const keys = makeKeys(kept);
	const steps = [
		checkHost,
		servePages(prototypes),
		serveDrawings(prototypes),
		keys.check,
		checkOrigin,
		serveFeed(prototypes),
		serveComments(prototypes),
		serveVersions(prototypes),
		serveUnsent(prototypes),
		serveChats(chats),
		serveSend(chats),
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
	return { inFront, kept, link: keys.link, close };
}
