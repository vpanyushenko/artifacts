// Keeps everyone but this Mac's own links out: a site that points its name at 127.0.0.1, and
// anything else on the Mac that finds the port.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Middleware } from '../src/lib/core/http.ts';
import { type Kept, keyLasts } from './kept.ts';

const refuse = (response: ServerResponse, says: string) => {
	response.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
	response.end(says);
};

/** Lets a request through only when it names the very address it came in on. */
export const checkHost: Middleware = (request, response, next) => {
	const { localAddress, localPort } = request.socket;
	if (request.headers.host === `${localAddress}:${localPort}`) next();
	else refuse(response, 'This address is not served here.');
};

/**
 * Lets a request that changes something through only from this server's own page. Another server's
 * page on this Mac counts as the same site to a browser, which sends our cookie along with its own
 * requests; and a prototype's page, sealed, comes from `null`.
 */
export const checkOrigin: Middleware = (request, response, next) => {
	const { method, headers } = request;
	const reads = method === 'GET' || method === 'HEAD';
	if (reads || headers.origin === `http://${headers.host}`) next();
	else refuse(response, 'Only the page itself can ask for this.');
};

/** A browser shares 127.0.0.1's cookies between ports, so each port's has a name of its own. */
const cookieName = (request: IncomingMessage) => `artifacts-key-${request.socket.localPort}`;

/** Each link has a key of its own, which works for a month, over restarts too. */
export function makeKeys(kept: Kept) {
	const check: Middleware = (request, response, next) => {
		const name = cookieName(request);
		const at = new URL(request.url ?? '/', 'http://here');
		const fromLink = at.searchParams.get('key');
		if (fromLink && kept.hasKey(fromLink)) {
			// The cookie carries it from here. The page's own address never had it, so it's in no
			// history and no copied link.
			at.searchParams.delete('key');
			response.writeHead(303, {
				'set-cookie': `${name}=${fromLink}; Path=/; Max-Age=${keyLasts}; HttpOnly; SameSite=Strict`,
				location: `/${at.pathname.replace(/^\/+/, '')}${at.search}`,
				'cache-control': 'no-store',
			});
			response.end();
			return;
		}
		const cookie = request.headers.cookie
			?.split('; ')
			.find((one) => one.startsWith(`${name}=`))
			?.slice(name.length + 1);
		if (cookie && kept.hasKey(cookie)) return next();
		refuse(response, 'This link has no key, or an old one. Open it again from artifacts.');
	};
	return {
		check,
		/** A link to `origin`, with its key. */
		link: (origin: string) => `${origin}/?key=${kept.newKey()}`,
	};
}
