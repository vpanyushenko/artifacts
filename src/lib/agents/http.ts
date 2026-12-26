import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Middleware } from '../core/http.ts';
import { isLetter } from '../core/letters.ts';
import type { Chats } from './chats.ts';
import { agentsNow } from './index.ts';
import { isAgent } from './names.ts';

const longest = 1_000_000;

/** What was sent, or nothing when it isn't JSON or is far too long. */
async function read(request: IncomingMessage): Promise<Record<string, unknown>> {
	let text = '';
	for await (const part of request.setEncoding('utf8')) {
		text += part;
		if (text.length > longest) return {};
	}
	try {
		return Object(JSON.parse(text));
	} catch {
		return {};
	}
}

function answer(response: ServerResponse, status: number, said: unknown = {}) {
	response.writeHead(status, {
		'content-type': 'application/json; charset=utf-8',
		'cache-control': 'no-store',
	});
	response.end(JSON.stringify(said));
}

/** The version it's about, and the step of it when that isn't the newest. */
export const readAbout = ({ version, step }: Record<string, unknown>) => ({
	...(isLetter(version) && { version }),
	...(typeof step === 'number' && { step }),
});

async function follow(chats: Chats, id: string, response: ServerResponse) {
	const leave = await chats.follow(id, (news) => {
		if (!response.headersSent) {
			response.writeHead(200, {
				'content-type': 'text/event-stream',
				'cache-control': 'no-store',
			});
		}
		response.write(`data: ${news}\n\n`);
	});
	if (!leave) return answer(response, 404);
	if (response.destroyed) leave();
	response.on('close', leave);
}

async function change(chats: Chats, id: string, does: string, said: Record<string, unknown>) {
	const { ask, agent, turn } = said;
	const about = readAbout(said);
	if (does === 'stop') return chats.stop(id);
	if (does === 'again') return isAgent(agent) && chats.again(id, String(turn), agent, about);
	if (does === 'take-back') return chats.takeBack(id, String(turn));
	if (does !== 'ask' || typeof ask !== 'string' || !ask.trim() || !isAgent(agent)) return false;
	if (!id) return { id: await chats.create(ask.trim(), agent) };
	return chats.add(id, ask.trim(), agent, about);
}

/**
 * The chat over HTTP. `GET /agents` lists them. `POST /chat/ask` asks for a new prototype. For one
 * there is, `GET /chat/of/its-id` is its conversation as it goes, and `POST /chat/ask/its-id` asks
 * for a change, as `stop`, `again` and `take-back` do what they say.
 */
export const serveChats =
	(chats: Chats): Middleware =>
	async (request, response, next) => {
		const { method, url = '' } = request;
		const [, does, written = ''] = url.match(/^\/chat\/([a-z-]+)(?:\/([^/?]+))?$/) ?? [];
		if (url !== '/agents' && !does) return next();
		try {
			const id = decodeURIComponent(written);
			if (url === '/agents') answer(response, 200, await agentsNow());
			else if (method === 'GET' && does === 'of') await follow(chats, id, response);
			else if (method === 'POST' && does) {
				const done = await change(chats, id, does, await read(request));
				answer(response, done ? 200 : 404, done);
			} else answer(response, 405);
		} catch (error) {
			console.error(`${method} ${url} went wrong:`, error);
			if (!response.headersSent) answer(response, 500);
		}
	};
