// What stands in front of the app's pages, the same for a built app and for `bun run dev`.
import { join, resolve } from 'node:path';
import { type Middleware, serveFeed, servePages } from '../src/lib/core/http.ts';
import { openPrototypes } from '../src/lib/core/prototypes.ts';
import { checkHost, makeKeys } from './guard.ts';

const samples = resolve(import.meta.dirname, '../samples');

export async function openArtifacts(data: string, key?: string) {
	const prototypes = await openPrototypes(join(data, 'prototypes'), samples);
	const keys = makeKeys(key);
	const steps = [checkHost, servePages(prototypes), keys.check, serveFeed(prototypes)];
	const inFront: Middleware = (request, response, next) => {
		const take = (at: number): void => {
			const step = steps[at];
			if (step) step(request, response, () => take(at + 1));
			else next();
		};
		take(0);
	};
	return { inFront, link: keys.link, close: prototypes.close };
}
