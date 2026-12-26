import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { openArtifacts } from './artifacts.ts';
import type { Browser } from './browser.ts';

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

/** Serves the app built into `dir`, with what it keeps in `data`. Its `url` is a link with a key. */
export async function serveBuild(
	dir: string,
	data: string,
	port?: number,
	browser?: Browser,
): Promise<Running> {
	process.env.PROTOCOL_HEADER = 'x-forwarded-proto';
	const { handler } = await import(join(dir, 'handler.js'));
	const { inFront, link, close } = await openArtifacts(data, { browser });
	const server = await serve(
		(request, response) => inFront(request, response, () => handler(request, response)),
		port,
	);
	return {
		url: link(server.url),
		stop: () => {
			close();
			return server.stop();
		},
	};
}
