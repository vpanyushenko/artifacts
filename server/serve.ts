import type { RequestListener } from 'node:http';
import { join } from 'node:path';
import { openArtifacts } from './artifacts.ts';
import type { Browser } from './browser.ts';
import { type Running, serve } from './listen.ts';

/** The same port as the last time, when that's free, for the pages still open on it. Or any other. */
const serveAgain = (handler: RequestListener, last: number | undefined) =>
	serve(handler, last).catch((error: NodeJS.ErrnoException) => {
		if (!last || error.code !== 'EADDRINUSE') throw error;
		return serve(handler);
	});

/**
 * Serves the app built into `dir`, with what it keeps in `data`. Its `url` is a link with a key. With
 * no `port`, or 0, it's on the one it had the last time.
 */
export async function serveBuild(
	dir: string,
	data: string,
	port?: number,
	browser?: Browser,
): Promise<Running> {
	process.env.PROTOCOL_HEADER = 'x-forwarded-proto';
	const { handler } = await import(join(dir, 'handler.js'));
	const { inFront, kept, link, close } = await openArtifacts(data, browser, handler);
	const listener: RequestListener = (request, response) =>
		inFront(request, response, () => handler(request, response));
	const server = port ? await serve(listener, port) : await serveAgain(listener, kept.port);
	if (!port) kept.port = Number(new URL(server.url).port);
	return {
		url: link(server.url),
		stop: async () => {
			await close();
			return server.stop();
		},
	};
}
