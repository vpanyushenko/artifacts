// Keeps everyone but this Mac's own links out: a site that points its name at 127.0.0.1, and
// anything else on the Mac that finds the port.
import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Middleware } from '../src/lib/core/http.ts';

export const newKey = () => randomBytes(24).toString('base64url');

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

/** Each link has a key of its own, or `always`, for a server that starts over under an open page. */
export function makeKeys(always?: string) {
	const keys = new Set(always ? [always] : []);
	const check: Middleware = (request, response, next) => {
		const name = cookieName(request);
		const fromLink = request.url?.match(/[?&]key=([\w-]+)/)?.[1];
		if (fromLink && keys.has(fromLink)) {
			// The page takes the key out of its address (app.html); the cookie carries it from here.
			response.setHeader('set-cookie', `${name}=${fromLink}; Path=/; HttpOnly; SameSite=Strict`);
			return next();
		}
		const cookie = request.headers.cookie
			?.split('; ')
			.find((one) => one.startsWith(`${name}=`))
			?.slice(name.length + 1);
		if (cookie && keys.has(cookie)) return next();
		refuse(response, 'This link has no key, or an old one. Open it again from artifacts.');
	};
	return {
		check,
		/** A link to `origin`, with its key. */
		link(origin: string) {
			const key = always ?? newKey();
			keys.add(key);
			return `${origin}/?key=${key}`;
		},
	};
}
