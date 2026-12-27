// Each prototype's conversation, kept beside it as chat.json. What's asked is done one at a time in
// each, on the version it was asked of, and what comes of it is that version's next step, that of each
// other one it names, or a new version (making.ts).
import { randomUUID } from 'node:crypto';
import { rename } from 'node:fs/promises';
import { join } from 'node:path';
import { lastOf } from '../core/comment.ts';
import { writeWhole } from '../core/draft.ts';
import { readOwn } from '../core/folder.ts';
import { firstLetter } from '../core/letters.ts';
import { mostPictures, type Prototypes } from '../core/prototypes.ts';
import type { At, Comment } from '../core/types.ts';
import type { Look } from '../guide/check.ts';
import { guide } from '../guide/guide.ts';
import type { AgentEvent, Session } from './agent.ts';
import { brief } from './brief.ts';
import { agents, agentsNow } from './index.ts';
import { stopped } from './look-over.ts';
import { make, type Ready, type Words } from './making.ts';
import { names } from './names.ts';
import { readAnswers } from './sent.ts';
import {
	addMade,
	allStories,
	anewOf,
	canAskAgain,
	hasCome,
	hold,
	olderOf,
	place,
	readTurn,
	storyOf,
	unchangedOf,
} from './turns.ts';
import type { AgentId, ChatNews, Problem, Turn } from './types.ts';

type Kept = {
	turns: Turn[];
	/** The conversation each agent's own tool keeps, by its id there. */
	sessions: { [agent in AgentId]?: string };
	/** What the turn at work had finished, while its page is checked. Kept with it, so never one alone. */
	finished?: Ready;
};

type Chat = Kept & {
	id: string;
	followers: Set<(news: string) => void>;
	/** Set while an agent is at work here. */
	now?: { stopping: boolean; session?: Session; checking: AbortController };
};

/** The version a message is about, and its step when that isn't the newest. */
type About = { version?: string; step?: number };

/** How a message ended: its agent, and the `problem` that cut it short, or the person did. */
export type Ended = { agent: AgentId; problem?: Problem; byPerson?: boolean };

/** Words come many at a time. They're sent on, and saved, this often. */
const sendsEvery = 40;
const savesEvery = 1000;

const closed = 'The app closed before this was done.';
const tookBack: Problem = { says: 'You took them back.' };

export type Chats = ReturnType<typeof openChats>;

/** `look` opens a page for the check. Without it, pages are shown as their agents leave them. */
export function openChats(prototypes: Prototypes, look?: Look) {
	const { sent } = prototypes.comments;
	const chats = new Map<string, Promise<Chat | undefined>>();
	/** Those of them that were read. */
	const there = new Map<string, Chat>();
	let over = false;
	/** Told when no agent is at work in a prototype any more, and how its last message ended. */
	let rests: (id: string, ended?: Ended) => void = () => {};

	async function read(id: string): Promise<Chat | undefined> {
		const folder = prototypes.folder(id);
		if (!folder) return;
		let kept: Kept = { turns: [], sessions: {} };
		const text = await readOwn(folder, 'chat.json');
		if (text !== undefined) {
			try {
				const { turns, sessions = {}, finished } = JSON.parse(text);
				if (!Array.isArray(turns)) throw new Error('It has no turns.');
				kept = { turns: turns.map(readTurn), sessions, finished };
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
			else if (hasCome(turn) || turn.rest) await tellCut(id, turn, turn.problem);
			delete turn.making;
		}
		// One that was cut short after something came of it had its comments answered with that.
		const done = kept.turns.filter((turn) => turn.state === 'done' || hasCome(turn));
		await sent.releaseBut(
			id,
			done.map((turn) => turn.id),
		);
		const all = allStories(kept.turns);
		if (Object.keys(all).length) await prototypes.tellStories(id, all);
		return { ...kept, id, followers: new Set() };
	}

	/**
	 * That turn is answered, so far as it's done: keeps what its agent wrote of each of its comments, in
	 * the message too.
	 */
	function settle(id: string, turn: Turn, written?: string) {
		const { comments = [], on, made = [], rest = turn.id } = turn;
		const own = made.find(({ version }) => version === (on?.version ?? firstLetter));
		// With nothing changed on the page, it's answered on the step there was.
		const answers = readAnswers(written, comments, own?.step ?? on?.step);
		for (const one of comments) {
			const answer = answers.get(one.id);
			if (answer) lastOf(one).answer = answer;
		}
		return sent.settle(id, rest, answers);
	}

	/**
	 * What's said on the prototype too once a turn whose comments were answered is over, for who's where
	 * there's no chat: what cut its page's check short, or why it didn't come to some it was to change.
	 */
	function tellCut(id: string, turn: Turn, problem?: Problem) {
		const cut = turn.made?.findLast((one) => one.unchecked);
		const { version, step, unchecked } = cut ?? {};
		const at = version && step ? { version, step } : undefined;
		const those = turn.comments && unchangedOf(turn);
		const left = those?.left.length ? (problem ?? { says: 'It was stopped.' }) : undefined;
		// One reason is told. When another one kept it from the rest, that matters more than the check.
		const isBoth = !left || unchecked?.says === (problem ?? stopped).says;
		return prototypes.rest(id, unchecked && isBoth ? { ...unchecked, at } : left, those);
	}

	/**
	 * The app closed as `turn`'s page was checked. The page is saved now, with its agent's answers to the
	 * comments on it, and nothing's lost. What it still had to make isn't made.
	 */
	async function finish(id: string, kept: Kept, turn: Turn, ready: Ready) {
		const { page, answers, version = firstLetter, is, from } = ready;
		try {
			const at = await prototypes.save(id, version, page, { is, ...storyOf(turn) });
			const unchecked = { says: 'The app closed.' };
			const said = turn.said.length;
			addMade(kept.turns, turn, { ...at, said, ...(from && { from }), unchecked });
			await settle(id, turn, answers);
			await tellCut(id, turn, unchecked);
		} catch (error) {
			// What's kept stays as it is on disk, for the next time the app opens.
			return console.error(`Could not save the page that was finished in ${id}:`, error);
		}
		if (!turn.making || turn.making.at >= turn.making.of) {
			turn.state = 'done';
			delete turn.problem;
		}
		delete kept.finished;
		await save({ ...kept, id, followers: new Set() });
	}

	const find = (id: string) => {
		const chat = chats.get(id) ?? read(id);
		chats.set(id, chat);
		// Not there yet, or not to be read just now: looked for again the next time.
		chat.then(
			(found) => (found ? there.set(id, found) : chats.delete(id)),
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

	/** Says that to the turn's agent, and gives how it ended. */
	function ask(chat: Chat, turn: Turn, folder: string, { text, pictures, quiet = false }: Words) {
		return new Promise<AgentEvent & { type: 'end' }>((resolve) => {
			const { now } = chat;
			if (over || !now || now.stopping) return resolve({ type: 'end', how: 'stopped' });
			let piece: string | undefined;
			let sending: ReturnType<typeof setTimeout> | undefined;
			const saver = setInterval(() => save(chat), savesEvery);
			now.session = agents[turn.agent].start({
				folder,
				guide,
				session: chat.sessions[turn.agent],
				tell(event) {
					if (event.type === 'end') {
						clearTimeout(sending);
						clearInterval(saver);
						return resolve(event);
					}
					if (event.type === 'session') chat.sessions[turn.agent] = event.id;
					if (event.type === 'does') turn.doing = event.what;
					if (event.type === 'says' && !quiet) {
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
			now.session.send(text, pictures);
		});
	}

	/** Those messages' comments are the person's to send again. */
	async function giveBack(chat: Chat, messages: string[]) {
		for (const message of messages) await sent.release(chat.id, message);
	}

	/** Whether the version a turn is on was removed. It's set aside then, for when that's back. */
	const isAside = (id: string, { on }: Turn) => Boolean(on && !prototypes.newest(id, on.version));

	/** What's to be done next of what waits. */
	const nextOf = ({ id, turns }: Chat) =>
		turns.find((one) => one.state === 'waiting' && !isAside(id, one));

	/** Does what waits, one at a time, until nothing does. */
	async function work(chat: Chat): Promise<void> {
		const { id } = chat;
		const turn = nextOf(chat);
		if (!turn && !chat.now) rests(id);
		if (over || chat.now || !turn) return;
		const checking = new AbortController();
		chat.now = { stopping: false, checking };
		chat.finished = undefined;
		turn.state = 'working';
		turn.began = Date.now();
		changed(chat);
		/** Whether what it was asked is answered, and its comments with it, whatever comes after. */
		let isAnswered = false;
		try {
			const opened = await prototypes.work(id, names[turn.agent], turn.id, turn.on);
			if (!opened) {
				// Its version was removed just as it began. Stopped then too, comments alone are the person's to
				// send again, as those of what waited are.
				if (chat.now.stopping && !canAskAgain(turn)) {
					await sent.release(id, turn.id);
					chat.turns.splice(chat.turns.indexOf(turn), 1);
				} else {
					turn.state = chat.now.stopping ? 'held' : 'waiting';
					delete turn.began;
				}
				chat.now = undefined;
				changed(chat);
				return work(chat);
			}
			const { folder, start } = opened;
			// The rest of a message has its comments as they went the first time. What changed of them since
			// is told with the next one.
			const { comments, gone } = turn.rest
				? { comments: turn.comments ?? [], gone: [] }
				: await sent.begin(id, turn.id, turn.on?.version);
			turn.comments = comments.length ? comments : undefined;
			turn.gone = gone.length ? gone : undefined;
			if (!turn.ask && !turn.comments) {
				// They were all deleted just as it began. What it would have told of others is told later.
				await sent.release(id, turn.id);
				await prototypes.rest(id);
				chat.turns.splice(chat.turns.indexOf(turn), 1);
				chat.now = undefined;
				changed(chat);
				return work(chat);
			}
			turn.on = start.on;
			const ids = comments.map((one) => one.id);
			const pictures = await prototypes.pictures(id, ids);
			if (ids.length > mostPictures && pictures.size === mostPictures) turn.pictured = mostPictures;
			const askIt = () => {
				const remembers = chat.sessions[turn.agent] !== undefined;
				const text = brief(chat.turns, turn, remembers, start, [...pictures.keys()]);
				return ask(chat, turn, folder, { text, pictures: [...pictures.values()] });
			};
			const end = await make({
				prototypes,
				id,
				turn,
				start,
				look,
				signal: checking.signal,
				async begin() {
					const end = await askIt();
					if (end.how !== 'lost') return end;
					delete chat.sessions[turn.agent];
					return askIt();
				},
				ask: (words) => ask(chat, turn, folder, words),
				keep(ready) {
					chat.finished = ready;
					return changed(chat);
				},
				made(step) {
					chat.finished = undefined;
					addMade(chat.turns, turn, step);
					return changed(chat);
				},
				async answered() {
					await settle(id, turn, await prototypes.answers(id));
					isAnswered = true;
				},
				isOver: () => over,
			});
			// Nothing is saved once it's closed. A page that was finished is kept for when it opens again.
			if (over) return;
			if (end.how === 'failed') turn.problem = end.problem;
			if (end.how === 'lost') {
				turn.problem = { says: `${names[turn.agent]} couldn't begin a conversation.` };
			}
			turn.state = end.how === 'lost' ? 'failed' : end.how;
		} catch (error) {
			console.error(`A turn in ${id} went wrong:`, error);
			turn.state = 'failed';
			turn.problem = { says: `The app couldn't finish this: ${(error as Error).message}` };
		}
		if (!isAnswered) {
			await sent.release(id, turn.id).catch((error) => {
				console.error(`Could not give the comments of ${id} back:`, error);
			});
		}
		if (isAnswered || turn.rest) await tellCut(id, turn, turn.problem);
		else await prototypes.rest(id, turn.comments && turn.problem);
		delete turn.doing;
		delete turn.making;
		if (turn.state === 'failed') await giveBack(chat, hold(chat.turns));
		// Stopped or at its limit as its page was checked, it's done all the same. What's next would meet that.
		const byPerson = chat.now?.stopping || undefined;
		const met = turn.made?.at(-1)?.unchecked;
		const problem = byPerson ? stopped : (turn.problem ?? (met?.lasts && met));
		chat.finished = undefined;
		chat.now = undefined;
		if (over) return;
		rests(id, { agent: turn.agent, problem, byPerson });
		changed(chat);
		return work(chat);
	}

	/** A comment changed or deleted while its message waits changes in the message too. */
	function keepUp(chat: Chat) {
		let isChanged = false;
		for (const turn of [...chat.turns]) {
			if (turn.state !== 'waiting' || !turn.comments || turn.rest) continue;
			const now = (prototypes.commentsOf(chat.id) ?? []).filter(
				(one) => lastOf(one).sent?.in === turn.id,
			);
			if (JSON.stringify(now) === JSON.stringify(turn.comments)) continue;
			isChanged = true;
			turn.comments = now;
			if (!now.length) chat.turns.splice(chat.turns.indexOf(turn), 1);
		}
		if (isChanged) changed(chat);
		// What was set aside goes on once its version is back.
		work(chat);
	}
	const leave = prototypes.follow(() => {
		for (const chat of chats.values()) {
			chat.then(
				(found) => found && keepUp(found),
				() => undefined,
			);
		}
	});
	// As its chat is read, a page that was finished as the app closed is a step, and what was sent then
	// and came to nothing is given back, for whoever opens the prototype, in a browser too.
	const opened = Promise.all(
		prototypes
			.ids()
			.map((id) =>
				find(id).catch((error) => console.error(`Could not read the chat of ${id}:`, error)),
			),
	);

	async function put(chat: Chat, turn: Pick<Turn, 'id' | 'ask' | 'comments' | 'agent' | 'on'>) {
		place(chat.turns, { ...turn, state: 'waiting', said: [] });
		await changed(chat);
		work(chat);
	}

	/** The step a message is about. Undefined before there's one, and null when its version is gone. */
	function stepFor(id: string, { version, step }: About): At | null | undefined {
		const newest = prototypes.newest(id, version);
		if (!newest) return version ? null : undefined;
		return step ? { ...newest, step } : newest;
	}

	async function add(id: string, ask: string, agent: AgentId, about: About = {}) {
		const chat = await find(id);
		const on = stepFor(id, about);
		if (!chat || on === null) return false;
		await put(chat, { id: randomUUID(), ask, agent, on });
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
		 * Asks for a change to a prototype: to the version it's `about`, or to the first without one, from
		 * its newest step unless it names another. It waits its turn while the agent is at another.
		 */
		add,
		/**
		 * Sends the comments `ids` on that version as one message, as `add` does words. One that's sent
		 * already stays where it is. When they go is in going.ts.
		 */
		async send(id: string, ids: string[], agent: AgentId, about: About) {
			const chat = await find(id);
			const on = stepFor(id, about);
			if (!chat || !on) return;
			const message = randomUUID();
			const comments = await sent.send(id, ids, message, on.version);
			if (comments.length) await put(chat, { id: message, ask: '', comments, agent, on });
		},
		/** Settles once every conversation there was as the app opened is read. */
		opened,
		/** Whether an agent is at work there, or about to be. */
		isBusy(id: string) {
			const chat = there.get(id);
			return Boolean(chat && (chat.now || nextOf(chat)));
		},
		onRest(tell: typeof rests) {
			rests = tell;
		},
		/** The agent that was last asked there. */
		last: (id: string) => there.get(id)?.turns.at(-1)?.agent,
		/** The one that gets comments there: the one `picked` in the chat, or where none was, the last one asked. */
		async agentFor(id: string, picked?: AgentId) {
			const chat = await find(id);
			return picked ?? (chat ? usual(chat) : 'claude');
		},
		/** The older step a comment is for, or nothing for its version's newest. */
		olderFor: (id: string, comment: Comment) => olderOf(there.get(id)?.turns ?? [], comment),
		/**
		 * Asks `agent` for what was held, stopped or failed. What was held starts from the step it was
		 * asked on; the others are asked anew, as `add` has it, and comments alone on their own version,
		 * whichever is open. What came of one that was cut short stays where it is, and its agent is told,
		 * to do only what's left. Comments that nothing came of are sent again from the prototype.
		 */
		again: (id: string, turnId: string, agent: AgentId, about: About = {}) =>
			amend(id, turnId, (turns, turn) => {
				if (turn.state === 'waiting' || !canAskAgain(turn)) return;
				const newest = stepFor(id, turn.ask ? about : { version: turn.on?.version });
				const on = turn.state === 'held' ? turn.on : (newest ?? undefined);
				const anew = anewOf(turn, randomUUID(), agent, on);
				if (hasCome(turn)) {
					turn.state = 'done';
					delete turn.problem;
					delete turn.left;
				} else turns.splice(turns.indexOf(turn), 1);
				place(turns, anew);
			}),
		/** Takes back what no agent has begun. Its comments are the person's to send again. */
		async takeBack(id: string, turnId: string) {
			let agent: AgentId | undefined;
			const isThere = await amend(id, turnId, (turns, turn) => {
				if (turn.began) return;
				turns.splice(turns.indexOf(turn), 1);
				if (turn.comments) agent = turn.agent;
			});
			if (isThere) await sent.release(id, turnId);
			if (agent) rests(id, { agent, problem: tookBack, byPerson: true });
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
