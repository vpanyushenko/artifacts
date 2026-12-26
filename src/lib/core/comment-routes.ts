// Comments come in over HTTP, and their pictures' pages go out over it.
import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { TakenPage } from '../frame/picture.ts';
import { isId, readNewComment, readRect, readWords } from './comment.ts';
import { type Middleware, seal, sealed } from './http.ts';
import type { Prototypes } from './prototypes.ts';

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
