// Each prototype's conversation, kept beside it as chat.json. What's asked is done one at a time in
// each, and a turn that ends with its page changed is that prototype's next version.
import { randomUUID } from 'node:crypto';
import { rename } from 'node:fs/promises';
import { join } from 'node:path';
import { type Finished, writeWhole } from '../core/draft.ts';
import { readOwn } from '../core/folder.ts';
import { mostPictures, type Prototypes } from '../core/prototypes.ts';
import type { Look } from '../guide/check.ts';
import { guide } from '../guide/guide.ts';
import type { Shown } from '../guide/report.ts';
import type { AgentEvent, Session } from './agent.ts';
import { brief, type Start } from './brief.ts';
import { agents, agentsNow } from './index.ts';
import { lookOver } from './look-over.ts';
import { names } from './names.ts';
import { readAnswers } from './sent.ts';
import type { AgentId, ChatNews, Turn } from './types.ts';

type Kept = {
	turns: Turn[];
	/** The conversation each agent's own tool keeps, by its id there. */
	sessions: { [agent in AgentId]?: string };
	/** What the turn at work had finished, while its page is checked. Kept with it, so never one alone. */
	finished?: Finished;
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

/**
 * What waits is held, so nothing starts that the person didn't see start. A message of comments alone
 * goes: they're the person's to send again from the prototype. Gives the ids of those.
 */
function hold(turns: Turn[]): string[] {
	const gone = turns.filter(({ ask, state }) => !ask && (state === 'waiting' || state === 'held'));
	for (const turn of gone) turns.splice(turns.indexOf(turn), 1);
	for (const turn of turns) if (turn.state === 'waiting') turn.state = 'held';
	return gone.map(({ id }) => id);
}

/** What was asked while `turn` was at work, of the version it began from, is of its own: an "and also". */
function moveOn(turns: Turn[], { from, version }: Turn) {
	if (!version) return;
	for (const one of turns) if (!one.began && one.from === from) one.from = version;
}

export type Chats = ReturnType<typeof openChats>;

/** `look` opens a page for the check. Without it, pages are shown as their agents leave them. */
export function openChats(prototypes: Prototypes, look?: Look) {
	const { sent } = prototypes.comments;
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
		const done = kept.turns.filter(({ state }) => state === 'done').map((turn) => turn.id);
		await sent.releaseBut(id, done);
		return { ...kept, id, followers: new Set() };
	}

	/** That turn is done: keeps what its agent wrote of each of its comments, in the message too. */
	function settle(id: string, turn: Turn, version?: number, written?: string) {
		const { comments = [] } = turn;
		const answers = readAnswers(written, comments, version);
		for (const one of comments) one.answer = answers.get(one.id);
		return sent.settle(id, turn.id, answers);
	}

	/**
	 * The app closed as `turn`'s page was checked. The page is its version now, with its agent's
	 * answers to the comments on it, and nothing's lost.
	 */
	async function finish(id: string, kept: Kept, turn: Turn, { page, answers }: Finished) {
		const unchecked = { says: 'The app closed.' };
		try {
			turn.version = await prototypes.addVersion(id, page, unchecked);
			await settle(id, turn, turn.version, answers);
		} catch (error) {
			// What's kept stays as it is on disk, for the next time the app opens.
			return console.error(`Could not save the page that was finished in ${id}:`, error);
		}
		turn.state = 'done';
		turn.unchecked = unchecked;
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

	/**
	 * Has the turn's agent do it, with these pictures by comment, or see to its page once that's been
	 * looked over. Gives how it ended.
	 */
	function ask(
		chat: Chat,
		turn: Turn,
		folder: string,
		start: Start,
		pictures: Map<string, Uint8Array>,
		seen?: Shown,
	) {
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
			if (seen) return now.session.send(seen.text, seen.pictures);
			const text = brief(chat.turns, turn, before !== undefined, start, [...pictures.keys()]);
			now.session.send(text, [...pictures.values()]);
		});
	}

	/** Those messages' comments are the person's to send again. */
	async function giveBack(chat: Chat, messages: string[]) {
		for (const message of messages) await sent.release(chat.id, message);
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
			const { comments, gone } = await sent.begin(chat.id, turn.id);
			turn.comments = comments.length ? comments : undefined;
			turn.gone = gone.length ? gone : undefined;
			if (!turn.ask && !turn.comments) {
				// They were all deleted just as it began. What it would have told of others is told later.
				await sent.release(chat.id, turn.id);
				chat.turns.splice(chat.turns.indexOf(turn), 1);
				chat.now = undefined;
				changed(chat);
				return work(chat);
			}
			const { folder, ...start } = await prototypes.work(chat.id, names[turn.agent], turn.from);
			turn.from = start.from;
			const ids = comments.map(({ id }) => id);
			const pictures = await prototypes.pictures(chat.id, ids);
			if (ids.length > mostPictures && pictures.size === mostPictures) turn.pictured = mostPictures;
			const draft = prototypes.draft(chat.id);
			const before = await draft.read();
			let end = await ask(chat, turn, folder, start, pictures);
			if (end.how === 'lost') {
				delete chat.sessions[turn.agent];
				end = await ask(chat, turn, folder, start, pictures);
			}
			const finished = await draft.read();
			if (look && end.how === 'done' && finished && finished.page !== before?.page) {
				// It has said what it did. The rest of the turn is spent on its page.
				tell(chat, { turn });
				turn.unchecked = await lookOver({
					look,
					draft,
					finished,
					signal: checking.signal,
					keep(finished) {
						chat.finished = finished;
						return save(chat);
					},
					ask: (shown) => ask(chat, turn, folder, start, pictures, shown),
				});
			}
			// Nothing is saved once it's closed. A page that was finished is kept for when it opens again.
			if (over) return;
			if (end.how === 'failed') turn.problem = end.problem;
			if (end.how === 'lost') {
				turn.problem = { says: `${names[turn.agent]} couldn't begin a conversation.` };
			}
			const isDone = end.how === 'done';
			const settled = (version?: number, written?: string) =>
				isDone ? settle(chat.id, turn, version, written) : sent.release(chat.id, turn.id);
			// Said on the prototype too, for who sent them from where there's no chat.
			const trouble = turn.unchecked ?? (comments.length ? turn.problem : undefined);
			turn.version = await prototypes.rest(chat.id, isDone, settled, trouble);
			turn.state = end.how === 'lost' ? 'failed' : end.how;
			moveOn(chat.turns, turn);
		} catch (error) {
			console.error(`A turn in ${chat.id} went wrong:`, error);
			turn.state = 'failed';
			turn.problem = { says: `The app couldn't finish this: ${(error as Error).message}` };
			const settled = () => sent.release(chat.id, turn.id);
			await prototypes.rest(chat.id, false, settled, turn.problem).catch(() => {});
		}
		delete turn.doing;
		if (turn.state === 'failed') await giveBack(chat, hold(chat.turns));
		chat.finished = undefined;
		chat.now = undefined;
		if (over) return;
		changed(chat);
		return work(chat);
	}

	/** A comment changed or deleted while its message waits changes in the message too. */
	function keepUp(chat: Chat) {
		let isChanged = false;
		for (const turn of [...chat.turns]) {
			if (turn.state !== 'waiting' || !turn.comments) continue;
			const now = (prototypes.commentsOf(chat.id) ?? []).filter((one) => one.sent?.in === turn.id);
			if (JSON.stringify(now) === JSON.stringify(turn.comments)) continue;
			isChanged = true;
			turn.comments = now;
			if (!now.length) chat.turns.splice(chat.turns.indexOf(turn), 1);
		}
		if (isChanged) changed(chat);
	}
	const leave = prototypes.follow(() => {
		for (const chat of chats.values()) {
			chat.then(
				(found) => found && keepUp(found),
				() => undefined,
			);
		}
	});
	// As its chat is read, a page that was finished as the app closed is a version, and what was sent
	// then and came to nothing is given back, for whoever opens the prototype, in a browser too.
	for (const id of prototypes.ids()) {
		find(id).catch((error) => console.error(`Could not read the chat of ${id}:`, error));
	}

	async function put(chat: Chat, turn: Pick<Turn, 'id' | 'ask' | 'comments' | 'agent' | 'from'>) {
		place(chat.turns, { ...turn, state: 'waiting', said: [] });
		await changed(chat);
		work(chat);
	}

	async function add(id: string, ask: string, agent: AgentId, from = prototypes.newest(id)) {
		const chat = await find(id);
		if (!chat) return false;
		await put(chat, { id: randomUUID(), ask, agent, from });
		return true;
	}

	/** The agent this prototype was last asked of, or else the first that can be. */
	async function usual({ turns }: Chat): Promise<AgentId> {
		const last = turns.at(-1)?.agent;
		return last ?? (await agentsNow()).find(({ problem }) => !problem)?.id ?? 'claude';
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
		 * Sends the comments `ids` as one message, as `add` does words. One that's sent already stays
		 * where it is. Without a `picked` agent, as where there's no chat, the one last asked gets it.
		 * Gives how many went, or nothing when there's no such prototype.
		 */
		async send(id: string, ids: string[], picked?: AgentId, from = prototypes.newest(id)) {
			const chat = await find(id);
			if (!chat) return;
			const agent = picked ?? (await usual(chat));
			const message = randomUUID();
			const comments = await sent.send(id, ids, message);
			if (comments.length) await put(chat, { id: message, ask: '', comments, agent, from });
			return comments.length;
		},
		/**
		 * Asks `agent` for what was held, stopped or failed. What was held starts from the version it was
		 * asked on; the others are asked anew, of version `from` as `add` has it. Comments alone are sent
		 * again from the prototype.
		 */
		again: (id: string, turnId: string, agent: AgentId, from?: number) =>
			amend(id, turnId, (turns, turn) => {
				if (turn.state === 'waiting' || !turn.ask) return;
				const start = turn.state === 'held' ? turn.from : (from ?? prototypes.newest(id));
				turns.splice(turns.indexOf(turn), 1);
				const { ask } = turn;
				place(turns, { id: turnId, ask, agent, from: start, state: 'waiting', said: [] });
			}),
		/** Takes back what no agent has begun. Its comments are the person's to send again. */
		async takeBack(id: string, turnId: string) {
			const isThere = await amend(id, turnId, (turns, turn) => {
				if (!turn.began) turns.splice(turns.indexOf(turn), 1);
			});
			if (isThere) await sent.release(id, turnId);
			return isThere;
		},
		/** Stops the agent. What waited is held. */
		async stop(id: string) {
			const chat = await find(id);
			if (!chat?.now) return false;
			const back = hold(chat.turns);
			chat.now.stopping = true;
			chat.now.session?.stop();
			chat.now.checking.abort();
			await giveBack(chat, back);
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
			leave();
			for (const chat of chats.values()) {
				chat.then((found) => {
					found?.now?.session?.stop();
					found?.now?.checking.abort();
				});
			}
		},
	};
}
