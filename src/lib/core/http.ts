import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { TakenPage } from '../frame/picture.ts';
import { addFrameScript } from '../frame/script.ts';
import { isId, readNewComment, readRect, readWords } from './comment.ts';
import type { Prototypes } from './prototypes.ts';

/** Answers the request, or hands it on with `next`. */
export type Middleware = (
	request: IncomingMessage,
	response: ServerResponse,
	next: () => void,
) => void;

// What seals a prototype's page, wherever it's opened. `sandbox` gives it an origin of its own, so
// it can't reach the app's page or cookies even in a tab by itself. `default-src 'none'` keeps it
// off the network: what it shows is in its own HTML. WebRTC is the one way out no policy shuts in
// Chromium, so whoever shows the page shuts it, as the app's window does (app/main.ts).
const seal = (scripts: string, shownBy: string) =>
	[
		'sandbox allow-scripts',
		"default-src 'none'",
		`script-src ${scripts}`,
		"style-src 'unsafe-inline'",
		'img-src data: blob:',
		'media-src data: blob:',
		'font-src data:',
		"base-uri 'none'",
		"form-action 'none'",
		`frame-ancestors ${shownBy}`,
	].join('; ');

const sealed = (policy: string) => ({
	'content-type': 'text/html; charset=utf-8',
	'content-security-policy': policy,
	'cache-control': 'no-store',
	'referrer-policy': 'no-referrer',
	'x-content-type-options': 'nosniff',
	'x-dns-prefetch-control': 'off',
});

/** The prototypes' own pages. Each address holds its prototype's key, so these need no other. */
export const servePages =
	(prototypes: Prototypes): Middleware =>
	async (request, response, next) => {
		const [, key, version] = request.url?.match(/^\/page\/([\w-]+)\/(\d+)(?:\?|$)/) ?? [];
		if (!key) return next();
		const html = await prototypes.page(key, Number(version));
		const policy = seal("'unsafe-inline'", "'self'");
		response.writeHead(html === undefined ? 404 : 200, sealed(policy));
		response.end(html === undefined ? 'This version is gone.' : addFrameScript(html));
	};

/**
 * Pages to take a comment's picture of, each while it's taken, at an address of its own. Only the
 * script that puts the page as it was runs in it, and none of the prototype's.
 */
export const serveDrawings =
	(prototypes: Prototypes): Middleware =>
	(request, response, next) => {
		const [, key] = request.url?.match(/^\/drawing\/([\w-]+)$/) ?? [];
		if (!key) return next();
		const nonce = randomBytes(16).toString('base64url');
		const html = prototypes.drawing(key, nonce);
		const policy = seal(`'nonce-${nonce}'`, "'none'");
		response.writeHead(html === undefined ? 404 : 200, sealed(policy));
		response.end(html ?? 'This picture is taken.');
	};

const answer = (response: ServerResponse, status: number, says: unknown) => {
	response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
	response.end(JSON.stringify(says));
};

/** A request's JSON, or nothing when it isn't any or is over `most` bytes. */
async function readBody(request: IncomingMessage, most: number): Promise<unknown> {
	const parts: Buffer[] = [];
	let size = 0;
	for await (const part of request) {
		size += part.length;
		// Read to its end all the same, or the answer wouldn't get through.
		if (size <= most) parts.push(part);
	}
	if (size > most) return;
	try {
		return JSON.parse(Buffer.concat(parts).toString('utf8'));
	} catch {
		return;
	}
}

const fieldsOf = (body: unknown) =>
	(typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;

/** A page as the script in it read it, for `putPage` to put back. */
function readTakenPage(value: unknown): TakenPage | undefined {
	if (typeof value !== 'string') return;
	try {
		const { html, quirks, states, sheets } = JSON.parse(value);
		if (typeof html !== 'string' || !Array.isArray(states) || !Array.isArray(sheets)) return;
		return { html, quirks: Boolean(quirks), states, sheets };
	} catch {
		return;
	}
}

/**
 * Takes comments. Each answer is the prototype's comments as they are after it.
 *
 * - POST /prototypes/order/comments, a new one
 * - PATCH /prototypes/order/comments/<id>, `{ words }` or `{ deleted }`
 * - PUT /prototypes/order/comments/<id>/page, the page it was made on, for its picture
 */
export const serveComments =
	({ comments, commentsOf }: Prototypes): Middleware =>
	async (request, response, next) => {
		const [, name, comment, page] =
			request.url?.match(/^\/prototypes\/([^/?]+)\/comments(?:\/([\w-]+)(\/page)?)?$/) ?? [];
		if (!name) return next();
		// A page on another port of this Mac would come with the cookie, but it can't say it's this one.
		if (request.headers.origin !== `http://${request.headers.host}`) {
			return answer(response, 403, 'Only this page can comment.');
		}
		try {
			const id = decodeURIComponent(name);
			if (!commentsOf(id)) return answer(response, 404, 'This prototype is gone.');
			const change = `${request.method} ${comment ? (page ? 'page' : 'one') : 'all'}`;
			const body = fieldsOf(await readBody(request, page ? 40_000_000 : 1_000_000));
			let done: boolean | undefined;
			if (change === 'POST all') {
				const made = readNewComment(body);
				if (made) done = await comments.add(id, made);
			} else if (change === 'PATCH one' && isId(comment)) {
				const words = readWords(body.words);
				if (words) done = await comments.edit(id, comment, words);
				else if (body.deleted === true) done = await comments.remove(id, comment);
				else if (body.deleted === false) done = await comments.restore(id, comment);
			} else if (change === 'PUT page' && isId(comment)) {
				const taken = readTakenPage(body.page);
				const over = readRect(body.over);
				if (taken && over) done = await comments.picture(id, comment, taken, over);
			}
			if (done === undefined) return answer(response, 400, "That isn't a comment.");
			answer(response, done ? 200 : 404, commentsOf(id) ?? []);
		} catch (error) {
			console.error('Could not keep a comment:', error);
			answer(response, 500, "The comment couldn't be kept.");
		}
	};

/** The live feed: every prototype, now and after each change. A reader that lost it is up to date once it's back. */
export const serveFeed =
	(prototypes: Prototypes): Middleware =>
	(request, response, next) => {
		if (request.url !== '/feed') return next();
		response.writeHead(200, {
			'content-type': 'text/event-stream',
			'cache-control': 'no-store',
		});
		const leave = prototypes.follow((now) => response.write(`data: ${now}\n\n`));
		response.on('close', leave);
	};
