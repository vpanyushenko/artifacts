// Lets a phone change something only with a request it signed. Whoever reads along on the Wi-Fi has all
// that a request holds, but not the key it's signed with: they can neither make one nor change one, and
// one that came before is known by its number.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { readBody } from '../src/lib/core/json.ts';
import { signedIn, toSign } from '../src/lib/core/signed.ts';

/** What requests are signed with, and the numbers of those that came. Only one that's signed adds any. */
export type Signs = { key: string; came: Set<string> };

/** The most one can hold, in bytes: a page to take a comment's picture of, as comment-routes.ts has it. */
const most = 40_000_000;

const written = /^([\da-f]{32})\.([\da-f]{64})\.([\da-f]{64})$/;

function isSigned(signature: string, key: string, text: string) {
	const right = createHmac('sha256', key).update(text).digest();
	return timingSafeEqual(Buffer.from(signature, 'hex'), right);
}

/**
 * Hands on with `next` a request that only reads, as it is, and one that changes something once it's
 * known to be signed with `signs`, and to be new. That one is read by then, so `next` gets another in
 * its place, which holds what was signed and nothing else.
 */
export async function checkSigned(
	request: IncomingMessage,
	response: ServerResponse,
	signs: Signs | undefined,
	next: (request: IncomingMessage) => void,
) {
	const { method = '', url = '', headers, socket } = request;
	if (method === 'GET' || method === 'HEAD') return next(request);
	const refuse = (status: number, says: string) => {
		// Read to its end all the same, or the answer wouldn't get through.
		request.resume();
		response.writeHead(status, {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'no-store',
		});
		response.end(says);
	};
	const [, once = '', body = '', signature = ''] =
		written.exec(String(headers[signedIn] ?? '')) ?? [];
	if (!signs || !once || !isSigned(signature, signs.key, toSign({ method, path: url, once, body })))
		return refuse(401, 'Scan the code again to change anything.');
	const cameBefore = () => refuse(409, 'This came before.');
	if (signs.came.has(once)) return cameBefore();
	// It can be cut off halfway.
	const read = await readBody(request, most).catch(() => undefined);
	if (!read || createHash('sha256').update(read).digest('hex') !== body)
		return refuse(400, "This isn't what was signed.");
	// The same one can have come while this was read.
	if (signs.came.has(once)) return cameBefore();
	signs.came.add(once);
	const same = Object.assign(Readable.from(read.length ? [read] : []), {
		method,
		url,
		headers,
		socket,
	});
	next(same as unknown as IncomingMessage);
}
