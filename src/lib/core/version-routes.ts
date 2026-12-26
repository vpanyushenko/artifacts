import type { Middleware } from './http.ts';
import { answer, readFields } from './json.ts';
import type { Prototypes, Refused } from './prototypes.ts';

const why: Record<Refused, string> = {
	gone: 'This version is gone.',
	alone: "It's the only version there is.",
	busy: 'An agent is changing it.',
};

/**
 * `PATCH /prototypes/order/versions/B`, `{ removed }`: takes a version off its prototype, or brings it
 * back. The feed says so by the time it's answered.
 */
export const serveVersions =
	(prototypes: Prototypes): Middleware =>
	async (request, response, next) => {
		const [, name, letter] =
			request.url?.match(/^\/prototypes\/([^/?]+)\/versions\/([A-Z]{1,2})$/) ?? [];
		if (!name || !letter || request.method !== 'PATCH') return next();
		try {
			const { removed } = await readFields(request, 1000);
			if (typeof removed !== 'boolean') return answer(response, 400, "That isn't a change.");
			const refused = await prototypes.remove(decodeURIComponent(name), letter, removed);
			if (!refused) return answer(response, 200, {});
			answer(response, refused === 'gone' ? 404 : 409, why[refused]);
		} catch (error) {
			console.error('Could not remove a version:', error);
			answer(response, 500, "It couldn't be removed.");
		}
	};
