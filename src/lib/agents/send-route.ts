import type { Middleware } from '../core/http.ts';
import { answer, readFields } from '../core/json.ts';
import type { Chats } from './chats.ts';
import { isAgent } from './names.ts';

/**
 * `POST /send/its-id`, `{ comments, agent, from }`: sends a prototype's comments, by their ids, to an
 * agent as one message, for a change to version `from`, or to the newest without one. The answer says
 * how many went: one that's sent already, as from another window, doesn't go twice.
 */
export const serveSend =
	(chats: Chats): Middleware =>
	async (request, response, next) => {
		const [, name] = request.url?.match(/^\/send\/([^/?]+)$/) ?? [];
		if (!name || request.method !== 'POST') return next();
		try {
			const { comments, agent, from } = await readFields(request, 1_000_000);
			if (!Array.isArray(comments)) return answer(response, 400, "Those aren't comments.");
			const count = await chats.send(
				decodeURIComponent(name),
				comments.map(String),
				isAgent(agent) ? agent : undefined,
				typeof from === 'number' ? from : undefined,
			);
			answer(response, count === undefined ? 404 : 200, { sent: count ?? 0 });
		} catch (error) {
			console.error('Could not send the comments:', error);
			answer(response, 500, "The comments couldn't be sent.");
		}
	};
