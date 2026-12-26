// Keeps everyone but the app's own links out: a site that points its name at 127.0.0.1, anything
// else on the Mac that finds the port, and whoever else is on the Wi-Fi while phones are let in.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Middleware } from '../src/lib/core/http.ts';
import { keyLasts } from './kept.ts';

/** Has each step answer a request or hand it on to the next, and what's left to `next`. */
export const inTurn =
	(steps: Middleware[]): Middleware =>
	(request, response, next) => {
		const take = (at: number): void => {
			const step = steps[at];
			if (step) step(request, response, () => take(at + 1));
			else next();
		};
		take(0);
	};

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

/** Lets a request through only with a key that `hasKey` knows, from its link or then its cookie. */
export function makeKeys(
	{ hasKey }: { hasKey: (key: string) => boolean },
	refused = (response: ServerResponse) =>
		refuse(response, 'This link has no key, or an old one. Open it again from artifacts.'),
) {
	const check: Middleware = (request, response, next) => {
		const name = cookieName(request);
		const at = new URL(request.url ?? '/', 'http://here');
		const fromLink = at.searchParams.get('key');
		if (fromLink && hasKey(fromLink)) {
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
		if (cookie && hasKey(cookie)) return next();
		refused(response);
	};
	return { check };
}
