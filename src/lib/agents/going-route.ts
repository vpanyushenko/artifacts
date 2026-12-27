import type { Doing } from '../core/going.ts';
import type { Middleware } from '../core/http.ts';
import { answer, readFields } from '../core/json.ts';
import { isLetter } from '../core/letters.ts';
import type { Goings } from './going.ts';
import { isAgent } from './names.ts';

function readDoing(value: unknown): Doing | undefined {
	const { window, what, is, version, turn } = Object(value);
	if (typeof window !== 'string' || window.length > 64) return;
	if ((what !== 'page' && what !== 'chat' && what !== 'undo') || typeof turn !== 'number') return;
	return { window, what, is: is === true, turn, ...(isLetter(version) && { version }) };
}

/**
 * What a window says of the comments that aren't sent yet, which go by themselves (going.ts).
 *
 * - `POST /going/its-id`, of a prototype's: `{ doing }` is what someone's in the middle of there, which
 *   holds them back, and `{ again: true }` tries those again that didn't go.
 * - `POST /going`: `{ told: true }` once the person was told that they go by themselves. With `chat`,
 *   `{ agent }` is the one picked there, which gets them.
 */
export const serveGoing =
	(goings: Goings, isThere: (id: string) => boolean, { chat }: { chat: boolean }): Middleware =>
	async (request, response, next) => {
		const [is, name] = request.url?.match(/^\/going(?:\/([^/?]+))?$/) ?? [];
		if (!is || request.method !== 'POST') return next();
		try {
			const said = await readFields(request, 10_000);
			if (!name) {
				if (said.told === true) goings.tell();
				if (chat && isAgent(said.agent)) goings.pick(said.agent);
				return answer(response, 200, {});
			}
			const id = decodeURIComponent(name);
			if (!isThere(id)) return answer(response, 404, 'This prototype is gone.');
			const doing = readDoing(said.doing);
			if (doing) goings.doing(id, doing);
			if (said.again === true) goings.tryAgain(id);
			answer(response, 200, {});
		} catch (error) {
			console.error('Could not hear about the comments that wait:', error);
			answer(response, 500, "That couldn't be done.");
		}
	};
