// Each prototype's conversation, kept beside it as chat.json. What's asked is done one at a time in
// each, and a turn that ends with its page changed is that prototype's next version.
import { randomUUID } from 'node:crypto';
import { rename } from 'node:fs/promises';
import { join } from 'node:path';
import { writeWhole } from '../core/draft.ts';
import { readOwn } from '../core/folder.ts';
import type { Prototypes } from '../core/prototypes.ts';
import type { Look } from '../guide/check.ts';
import { guide } from '../guide/guide.ts';
import type { Shown } from '../guide/report.ts';
import type { AgentEvent, Session } from './agent.ts';
import { brief, type Start } from './brief.ts';
import { agents } from './index.ts';
import { lookOver } from './look-over.ts';
import { names } from './names.ts';
import type { AgentId, ChatNews, Turn } from './types.ts';

type Kept = {
	turns: Turn[];
	/** The conversation each agent's own tool keeps, by its id there. */
	sessions: { [agent in AgentId]?: string };
	/** The last page the turn at work finished, while it's checked. Kept with it, so never one alone. */
	finished?: string;
};

type Chat = Kept & {
	id: string;
	followers: Set<(news: string) => void>;
	/** Set while an agent is at work here. */
	now?: { stopping: boolean; session?: Session; checking: AbortController };
};

/** Words come many at a time. They're sent on, and saved, this often. */
const sendsEvery = 40;
const savesEvery = 1000;

const closed = 'The app closed before this was done.';

/** Puts a turn after those that are done or wait, before those that are held. */
function place(turns: Turn[], turn: Turn) {
	const held = turns.findIndex(({ state }) => state === 'held');
	turns.splice(held < 0 ? turns.length : held, 0, turn);
}

/** What waits is held, so nothing starts that the person didn't see start. */
function hold(turns: Turn[]) {
	for (const turn of turns) if (turn.state === 'waiting') turn.state = 'held';
}

/** What was asked while `turn` was at work, of the version it began from, is of its own: an "and also". */
function moveOn(turns: Turn[], { from, version }: Turn) {
	if (!version) return;
	for (const one of turns) if (!one.began && one.from === from) one.from = version;
}

export type Chats = ReturnType<typeof openChats>;

/** `look` opens a page for the check. Without it, pages are shown as their agents leave them. */
export function openChats(prototypes: Prototypes, look?: Look) {
	const chats = new Map<string, Promise<Chat | undefined>>();
	let over = false;

	async function read(id: string): Promise<Chat | undefined> {
		const folder = prototypes.folder(id);
		if (!folder) return;
		let kept: Kept = { turns: [], sessions: {} };
		const text = await readOwn(folder, 'chat.json');
		if (text !== undefined) {
			try {
				const { turns, sessions = {}, finished } = JSON.parse(text);
				if (!Array.isArray(turns)) throw new Error('It has no turns.');
				kept = { turns, sessions, finished };
			} catch (error) {
				console.warn(`${folder}/chat.json can't be read, so it's now chat-unreadable.json:`, error);
				await rename(join(folder, 'chat.json'), join(folder, 'chat-unreadable.json'));
			}
		}
		hold(kept.turns);
		for (const turn of kept.turns) {
			if (turn.state !== 'working') continue;
			turn.state = 'failed';
			turn.problem = { says: closed };
			delete turn.doing;
			if (kept.finished) await finish(id, kept, turn, kept.finished);
		}
		return { ...kept, id, followers: new Set() };
	}

	/** The app closed as `turn`'s page was checked. The page is its version now, and nothing's lost. */
	async function finish(id: string, kept: Kept, turn: Turn, page: string) {
		try {
			turn.version = await prototypes.addVersion(id, page);
		} catch (error) {
			// What's kept stays as it is on disk, for the next time the app opens.
			return console.error(`Could not save the page that was finished in ${id}:`, error);
		}
		turn.state = 'done';
		turn.unchecked = { says: 'The app closed.' };
		delete turn.problem;
		moveOn(kept.turns, turn);
		delete kept.finished;
		await save({ ...kept, id, followers: new Set() });
	}

	const find = (id: string) => {
		const chat = chats.get(id) ?? read(id);
		chats.set(id, chat);
		// Not there yet, or not to be read just now: looked for again the next time.
		chat.then(
			(found) => found || chats.delete(id),
			() => chats.delete(id),
		);
		return chat;
	};

	const tell = (chat: Chat, news: ChatNews) => {
		const text = JSON.stringify(news);
		for (const follower of chat.followers) follower(text);
	};

	let saving = Promise.resolve();
	const save = (chat: Chat) => {
		saving = saving.then(async () => {
			const folder = prototypes.folder(chat.id);
			if (over || !folder) return;
			const { turns, sessions, finished } = chat;
			try {
				const kept: Kept = { turns, sessions, finished };
				await writeWhole(folder, 'chat.json', JSON.stringify(kept, null, '\t'));
			} catch (error) {
				console.error(`Could not save the conversation in ${folder}:`, error);
			}
		});
		return saving;
	};

	/** The list of turns changed, or how one stands: everyone hears at once, and it's saved. */
	const changed = (chat: Chat) => {
		tell(chat, { turns: chat.turns });
		return save(chat);
	};

	/** Has the turn's agent do it, or see to its page once it's been looked over. Gives how it ended. */
	function ask(chat: Chat, turn: Turn, folder: string, start: Start, seen?: Shown) {
		return new Promise<AgentEvent & { type: 'end' }>((resolve) => {
			const { now } = chat;
			if (over || !now || now.stopping) return resolve({ type: 'end', how: 'stopped' });
			let piece: string | undefined;
			let sending: ReturnType<typeof setTimeout> | undefined;
			const saver = setInterval(() => save(chat), savesEvery);
			const before = chat.sessions[turn.agent];
			now.session = agents[turn.agent].start({
				folder,
				guide,
				session: before,
				tell(event) {
					if (event.type === 'end') {
						clearTimeout(sending);
						clearInterval(saver);
						return resolve(event);
					}
					if (event.type === 'session') chat.sessions[turn.agent] = event.id;
					if (event.type === 'does') turn.doing = event.what;
					// What it says of its page then is to the app, not to the person.
					if (event.type === 'says' && !seen) {
						if (event.piece !== piece) turn.said.push('');
						piece = event.piece;
						turn.said.push((turn.said.pop() ?? '') + event.text);
						delete turn.doing;
					}
					sending ??= setTimeout(() => {
						sending = undefined;
						tell(chat, { turn });
					}, sendsEvery);
				},
			});
			if (seen) now.session.send(seen.text, seen.pictures);
			else now.session.send(brief(chat.turns, turn, before !== undefined, start));
		});
	}

	/** Does what waits, one at a time, until nothing does. */
	async function work(chat: Chat): Promise<void> {
		const turn = chat.turns.find(({ state }) => state === 'waiting');
		if (over || chat.now || !turn) return;
		const checking = new AbortController();
		chat.now = { stopping: false, checking };
		chat.finished = undefined;
		turn.state = 'working';
		turn.began = Date.now();
		changed(chat);
		try {
			const { folder, ...start } = await prototypes.work(chat.id, turn.from);
			turn.from = start.from;
			const draft = prototypes.draft(chat.id);
			const before = await draft.read();
			let end = await ask(chat, turn, folder, start);
			if (end.how === 'lost') {
				delete chat.sessions[turn.agent];
				end = await ask(chat, turn, folder, start);
			}
			const page = await draft.read();
			if (look && end.how === 'done' && page?.trim() && page !== before) {
				// It has said what it did. The rest of the turn is spent on its page.
				tell(chat, { turn });
				turn.unchecked = await lookOver({
					look,
					draft,
					page,
					signal: checking.signal,
					keep(finished) {
						chat.finished = finished;
						return save(chat);
					},
					ask: (shown) => ask(chat, turn, folder, start, shown),
				});
			}
			// Nothing is saved once it's closed. A page that was finished is kept for when it opens again.
			if (over) return;
			if (end.how === 'failed') turn.problem = end.problem;
			if (end.how === 'lost') {
				turn.problem = { says: `${names[turn.agent]} couldn't begin a conversation.` };
			}
			turn.version = await prototypes.rest(chat.id, end.how === 'done');
			turn.state = end.how === 'lost' ? 'failed' : end.how;
			moveOn(chat.turns, turn);
		} catch (error) {
			console.error(`A turn in ${chat.id} went wrong:`, error);
			turn.state = 'failed';
			turn.problem = { says: `The app couldn't finish this: ${(error as Error).message}` };
			await prototypes.rest(chat.id, false).catch(() => {});
		}
		delete turn.doing;
		if (turn.state === 'failed') hold(chat.turns);
		chat.finished = undefined;
		chat.now = undefined;
		if (over) return;
		changed(chat);
		return work(chat);
	}

	// A page that was finished as the app closed is its version from now on, whichever one is opened.
	for (const id of prototypes.ids()) {
		find(id).catch((error) => console.error(`Could not read the chat of ${id}:`, error));
	}

	async function add(id: string, ask: string, agent: AgentId, from?: number) {
		const chat = await find(id);
		if (!chat) return false;
		const start = from ?? prototypes.newest(id);
		place(chat.turns, { id: randomUUID(), ask, agent, from: start, state: 'waiting', said: [] });
		await changed(chat);
		work(chat);
		return true;
	}

	/** Changes a turn that no agent is at. False when there's no such turn now. */
	async function amend(id: string, turnId: string, change: (turns: Turn[], turn: Turn) => void) {
		const chat = await find(id);
		const turn = chat?.turns.find((one) => one.id === turnId);
		if (!chat || !turn || turn.state === 'working' || turn.state === 'done') return false;
		change(chat.turns, turn);
		await changed(chat);
		work(chat);
		return true;
	}

	return {
		/** Asks for a new prototype, and gives its id. */
		async create(ask: string, agent: AgentId) {
			const id = await prototypes.create(ask);
			await add(id, ask, agent);
			return id;
		},
		/**
		 * Asks for a change to a prototype, to its version `from`, or to the newest without one. It waits
		 * its turn while the agent is at another.
		 */
		add,
		/**
		 * Asks `agent` for what was held, stopped or failed. What was held starts from the version it was
		 * asked on; the others are asked anew, of version `from` as `add` has it.
		 */
		again: (id: string, turnId: string, agent: AgentId, from?: number) =>
			amend(id, turnId, (turns, turn) => {
				if (turn.state === 'waiting') return;
				const start = turn.state === 'held' ? turn.from : (from ?? prototypes.newest(id));
				turns.splice(turns.indexOf(turn), 1);
				const { ask } = turn;
				place(turns, { id: turnId, ask, agent, from: start, state: 'waiting', said: [] });
			}),
		/** Takes back what no agent has begun. */
		takeBack: (id: string, turnId: string) =>
			amend(id, turnId, (turns, turn) => {
				if (!turn.began) turns.splice(turns.indexOf(turn), 1);
			}),
		/** Stops the agent. What waited is held. */
		async stop(id: string) {
			const chat = await find(id);
			if (!chat?.now) return false;
			hold(chat.turns);
			chat.now.stopping = true;
			chat.now.session?.stop();
			chat.now.checking.abort();
			await changed(chat);
			return true;
		},
		/** Calls `follower` with what's said, now and as it goes, until the function it gives back is called. */
		async follow(id: string, follower: (news: string) => void) {
			const chat = await find(id);
			if (!chat) return;
			chat.followers.add(follower);
			follower(JSON.stringify({ turns: chat.turns } satisfies ChatNews));
			return () => chat.followers.delete(follower);
		},
		close() {
			over = true;
			for (const chat of chats.values()) {
				chat.then((found) => {
					found?.now?.session?.stop();
					found?.now?.checking.abort();
				});
			}
		},
	};
}
