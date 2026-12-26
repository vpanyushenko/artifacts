import type { AgentId, AgentNow, ChatNews, Turn } from './types.ts';

/** Follows a prototype's conversation for as long as the component that makes it shows. */
export class Chat {
	/** Undefined until the first word of the one that's open. */
	turns = $state.raw<Turn[]>();

	/** `id` is the prototype whose it is, or nothing when there's none yet. */
	constructor(id: () => string | undefined) {
		$effect(() => {
			const open = id();
			this.turns = open ? undefined : [];
			if (!open) return;
			const source = new EventSource(`/chat/of/${encodeURIComponent(open)}`);
			source.onmessage = ({ data }) => {
				const news: ChatNews = JSON.parse(data);
				this.turns =
					'turns' in news
						? news.turns
						: this.turns?.map((turn) => (turn.id === news.turn.id ? news.turn : turn));
			};
			return () => source.close();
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

/** Asks for a change to a prototype, or for a new one. Gives its id, or nothing when it wasn't sent. */
export async function ask(id: string | undefined, said: { ask: string; agent: AgentId }) {
	const sent = await post(id ? `ask/${encodeURIComponent(id)}` : 'ask', said);
	return sent && (id ?? sent.id);
}

export const stop = (id: string) => post(`stop/${encodeURIComponent(id)}`);
export const again = (id: string, turn: string) =>
	post(`again/${encodeURIComponent(id)}`, { turn });
export const takeBack = (id: string, turn: string) =>
	post(`take-back/${encodeURIComponent(id)}`, { turn });
