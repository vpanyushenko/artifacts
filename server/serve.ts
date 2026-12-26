import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { Draw } from '../src/lib/core/drawing.ts';
import { openArtifacts } from './artifacts.ts';

export type Running = { url: string; stop: () => Promise<void> };

/** Serves to this Mac alone. Port 0 is any free one. */
export async function serve(handler: RequestListener, port = 0): Promise<Running> {
	const server = createServer((request, response) => {
		// SvelteKit takes itself for https unless told, and would refuse its own forms.
		request.headers['x-forwarded-proto'] = 'http';
		handler(request, response);
	});
	await new Promise<void>((resolve, reject) => {
		server.once('error', reject);
		server.listen(port, '127.0.0.1', resolve);
	});
	const at = server.address() as AddressInfo;
	return {
		url: `http://${at.address}:${at.port}`,
		stop: () =>
			new Promise((resolve, reject) => {
				server.close((error) => (error ? reject(error) : resolve()));
				server.closeAllConnections();
			}),
	};
}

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
	draw?: Draw,
): Promise<Running> {
	process.env.PROTOCOL_HEADER = 'x-forwarded-proto';
	const { handler } = await import(join(dir, 'handler.js'));
	const { inFront, kept, link, close } = await openArtifacts(data, draw);
	const listener: RequestListener = (request, response) =>
		inFront(request, response, () => handler(request, response));
	const server = port ? await serve(listener, port) : await serveAgain(listener, kept.port);
	if (!port) kept.port = Number(new URL(server.url).port);
	return {
		url: link(server.url),
		stop: () => {
			close();
			return server.stop();
		},
	};
}
