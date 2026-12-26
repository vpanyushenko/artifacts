import { Live } from '../live.svelte.ts';
import type { AgentId, AgentNow, ChatNews, Turn } from './types.ts';

/** Follows a prototype's conversation for as long as the component that makes it shows. */
export class Chat {
	/** Undefined until the first word of the one that's open. */
	turns = $state.raw<Turn[]>();

	/**
	 * `id` is the prototype whose it is, or nothing when there's none yet. `onmade` is called with each
	 * turn that makes a version while this follows it.
	 */
	constructor(id: () => string | undefined, onmade: (turn: Turn) => void) {
		$effect(() => {
			const open = id();
			this.turns = open ? undefined : [];
			if (!open) return;
			const feed = new Live(`/chat/of/${encodeURIComponent(open)}`, {
				message: (data) => {
					const news: ChatNews = JSON.parse(data);
					const before = this.turns;
					this.turns =
						'turns' in news
							? news.turns
							: before?.map((turn) => (turn.id === news.turn.id ? news.turn : turn));
					for (const turn of this.turns ?? []) {
						const was = before?.find((one) => one.id === turn.id);
						if (was && !was.version && turn.version) onmade(turn);
					}
				},
			});
			return () => feed.close();
		});
	}
}

/** Which agents can be asked now. The person can install one, or sign in, while the app is open. */
export class Agents {
	/** Undefined until they've been looked up once. */
	now = $state.raw<AgentNow[]>();

	look = async () => {
		const answer = await fetch('/agents').catch(() => undefined);
		if (answer?.ok) this.now = await answer.json();
	};
}

async function post(path: string, said: object = {}): Promise<{ id?: string } | undefined> {
	const answer = await fetch(`/chat/${path}`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(said),
	}).catch(() => undefined);
	return answer?.ok ? answer.json() : undefined;
}

/** Who does it, and the version it starts from when that's an older one. */
type To = { agent: AgentId; from?: number };

/**
 * Asks for a change to a prototype, or for a new one. Gives its id, or nothing when it wasn't sent.
 */
export async function ask(id: string | undefined, said: To & { ask: string }) {
	const sent = await post(id ? `ask/${encodeURIComponent(id)}` : 'ask', said);
	return sent && (id ?? sent.id);
}

export const stop = (id: string) => post(`stop/${encodeURIComponent(id)}`);
export const again = (id: string, turn: string, to: To) =>
	post(`again/${encodeURIComponent(id)}`, { turn, ...to });
export const takeBack = (id: string, turn: string) =>
	post(`take-back/${encodeURIComponent(id)}`, { turn });
