// When comments go. They go to an agent by themselves, once the person has left the prototype alone for a
// while. The wait is here, on the server: one for every window, so it goes on whatever becomes of the
// one it began in, and a comment goes once.
import { isWaiting, lastOf } from '../core/comment.ts';
import { type Doing, type Going, type GoingNow, goesAfter, leftAfter } from '../core/going.ts';
import type { Prototypes } from '../core/prototypes.ts';
import type { Comment } from '../core/types.ts';
import type { Chats, Ended } from './chats.ts';
import { keeps, offline } from './keeps.ts';
import { names } from './names.ts';
import type { AgentId, Problem } from './types.ts';

/** How often it's looked whether what kept them is over. */
const looksEvery = 10_000;
/** Nothing ran for this long: the Mac slept. */
const sleptAfter = 4000;

/** What kept the last ones from going. */
type Stuck = {
	agent: AgentId;
	problem: Problem;
	/** The person did that: stopped the agent, or took them back. */
	byPerson?: boolean;
	/** Whether the chat says so already. */
	inChat?: true;
	/** Whether it can be told when it's over. They go by themselves then, and otherwise with the next one. */
	ends: boolean;
	/** Those that were there to go then, as `asIs` has them. */
	of: string[];
	looked: number;
};

/** One prototype's wait. Its times are by `performance.now()`, which no change of the clock moves. */
type Wait = {
	/** When someone last did something there. */
	at: number;
	/** What each window is in the middle of there, or was. */
	doing: Map<string, Pick<Doing, 'is' | 'version' | 'turn'> & { at: number }>;
	/** Those that didn't go and are to be tried again now, as the person asked. */
	now: Set<string>;
	stuck?: Stuck;
	/** Whether they're on their way to the agent. */
	isGoing: boolean;
	/** Those there are to go, as they last were. */
	ready: string[];
	/** What was last told of it. */
	told: string;
};

/** How it stands: what to tell of it, those that go now, and how long until that can change by itself. */
type Stand = { going: Going; due: Comment[]; next?: number };

const asIs = (comment: Comment) => {
	const { id, words } = lastOf(comment);
	return `${id} ${words}`;
};
const idOf = ({ id }: { id: string }) => id;

export type Goings = Awaited<ReturnType<typeof openGoings>>;

/** `remembers.told` is whether the person was ever told that comments go by themselves. */
export async function openGoings(
	prototypes: Prototypes,
	chats: Chats,
	remembers: { told: boolean },
) {
	const waits = new Map<string, Wait>();
	const followers = new Set<(now: string) => void>();
	/** The one picked in the chat. */
	let picked: AgentId | undefined;
	/** Nothing goes before a window is there to show it. From then on it goes with none open, too. */
	let isSeen = false;
	let over = false;

	const waitOf = (id: string): Wait => {
		const wait = waits.get(id) ?? {
			at: performance.now(),
			doing: new Map(),
			now: new Set(),
			isGoing: false,
			ready: [],
			told: '',
		};
		waits.set(id, wait);
		return wait;
	};
	await chats.opened;

	/** Those that are finished and not sent, with no change to them half written. */
	function readyIn(id: string): Comment[] {
		const halves = prototypes.unsent.of(id).map(idOf);
		return (prototypes.commentsOf(id) ?? []).filter(
			(one) => isWaiting(one) && !halves.includes(one.id) && prototypes.newest(id, one.version),
		);
	}

	function stand(id: string, wait: Wait): Stand | undefined {
		const ready = readyIn(id);
		if (!ready.length) return;
		const { stuck } = wait;
		const agent = stuck?.agent ?? picked ?? chats.last(id);
		const as = (is: Going['is'], ones = ready): Going => ({
			ids: ones.map(idOf),
			is,
			...(agent && { to: names[agent] }),
		});
		const now = ready.filter((one) => wait.now.has(one.id));
		if (chats.isBusy(id) && (now.length || !stuck)) {
			return { going: as('working'), due: [] };
		}
		if (now.length) return { going: { ...as('soon', now), in: 0 }, due: now, next: 0 };
		if (stuck) {
			const { problem, ends, byPerson, inChat } = stuck;
			const { says, command, until } = problem;
			const why = {
				says,
				command,
				byPerson,
				inChat,
				...(ends && { ends: until ?? (true as const) }),
			};
			return { going: { ...as('stuck'), why }, due: [] };
		}
		if (!remembers.told) return { going: as('new'), due: [] };

		const time = performance.now();
		const holding = [...wait.doing.values()].filter((one) => one.is && time - one.at < leftAfter);
		const isHeld = (comment: Comment) =>
			holding.some(({ version }) => !version || version === comment.version);
		const free = ready.filter((one) => !isHeld(one));
		if (!free.length) return { going: as('busy'), due: [] };
		const held = ready.filter(isHeld).map(idOf);
		const left = Math.max(0, wait.at + goesAfter - time);
		return {
			going: { ...as('soon', free), in: left, ...(held.length && { held }) },
			due: left ? [] : free,
			next: left,
		};
	}

	/** What a window is told, now. */
	const nowAll = () => {
		const all: GoingNow = {};
		for (const [id, wait] of waits) {
			const going = stand(id, wait)?.going;
			if (going) all[id] = going;
		}
		return JSON.stringify(all);
	};

	const startOver = () => {
		for (const wait of waits.values()) wait.at = performance.now();
	};

	let timer: ReturnType<typeof setTimeout> | undefined;
	let ran = Date.now();
	/** After a sleep the time starts over, so nothing goes that nobody could see was about to. */
	function wake() {
		if (timer && Date.now() - ran > sleptAfter) startOver();
		ran = Date.now();
	}
	/** Looks again while there's any that waits: each second, to know of a sleep, or as one is to go. */
	function plan() {
		clearTimeout(timer);
		timer = undefined;
		if (over) return;
		const stands = [...waits].flatMap(([id, wait]) => stand(id, wait) ?? []);
		if (!stands.some(({ going }) => going.is !== 'new')) return;
		const next = Math.min(1000, ...stands.map((one) => one.next || 1000));
		timer = setTimeout(() => {
			look(...waits.keys());
		}, next);
	}

	/** Sees how those of these prototypes stand, sends what it's time for, and tells of what changed. */
	function look(...ids: string[]) {
		if (over || !isSeen) return;
		wake();
		let isNews = false;
		for (const id of ids) {
			const wait = waitOf(id);
			if (wait.stuck && performance.now() - wait.stuck.looked > looksEvery) lookAgain(id, wait);
			const now = stand(id, wait);
			if (now?.due.length && !wait.isGoing) go(id, wait);
			const { going } = now ?? {};
			const at = going?.in && Math.round((performance.now() + going.in) / 50);
			const told = going ? JSON.stringify({ ...going, in: at }) : '';
			isNews ||= told !== wait.told;
			wait.told = told;
		}
		if (isNews) {
			const all = nowAll();
			for (const follower of followers) follower(all);
		}
		plan();
	}

	/** Sends the first of those that are due, with the others for the same step. */
	async function go(id: string, wait: Wait) {
		wait.isGoing = true;
		let agent = picked ?? 'claude';
		try {
			agent = await chats.agentFor(id, picked);
			const problem = await keeps(agent);
			if (problem) return stick(id, { agent, problem, ends: true });
			// Someone can have begun something in the meantime.
			const due = stand(id, wait)?.due ?? [];
			const [first] = due;
			if (!first) return;
			const step = prototypes.olderFor(id, first);
			const ids = due
				.filter((one) => one.version === first.version && prototypes.olderFor(id, one) === step)
				.map(idOf);
			for (const one of ids) wait.now.delete(one);
			await chats.send(id, ids, agent, { version: first.version, step });
			if (readyIn(id).some((one) => ids.includes(one.id))) throw new Error('They were not kept.');
		} catch (error) {
			console.error(`Could not send the comments of ${id}:`, error);
			stick(id, { agent, problem: { says: 'The app couldn’t send them.' }, ends: false });
		} finally {
			wait.isGoing = false;
			look(id);
		}
	}

	/** Nothing keeps them any more. The time starts over, so none goes that nobody could see was about to. */
	function letGo(wait: Wait) {
		wait.stuck = undefined;
		wait.at = performance.now();
	}

	/**
	 * Whether what kept them is no matter now, as another agent than that one gets them. What the person
	 * stopped or took back still waits for their word.
	 */
	const isPast = ({ agent, byPerson }: Pick<Stuck, 'agent' | 'byPerson'>) =>
		Boolean(picked && picked !== agent && !byPerson);

	/** They stay, and that's why. */
	function stick(id: string, why: Omit<Stuck, 'of' | 'looked'>) {
		const wait = waitOf(id);
		wait.now.clear();
		const of = readyIn(id).map(asIs);
		if (isPast(why)) letGo(wait);
		else wait.stuck = of.length ? { ...why, of, looked: performance.now() } : undefined;
		return wait.stuck;
	}

	/** Whether what kept them is over. The time then starts over. */
	async function lookAgain(id: string, wait: Wait) {
		const { stuck } = wait;
		if (!stuck?.ends) return;
		stuck.looked = performance.now();
		// Whoever signs in does it on this Mac, and comes back to a window here.
		if (!stuck.problem.until && stuck.problem !== offline && !followers.size) return;
		const problem = await keeps(stuck.agent, stuck.problem);
		if (wait.stuck !== stuck) return;
		if (problem) wait.stuck = { ...stuck, problem };
		else letGo(wait);
		look(id);
	}

	/** No agent is at work in a prototype any more. `ended` is how the last message there did, once it has. */
	async function rest(id: string, ended?: Ended) {
		if (over) return;
		const { agent, problem, byPerson } = ended ?? {};
		const wait = waitOf(id);
		if (!agent || !problem) {
			// It's back, but what the person stopped still waits for their word.
			if (agent && wait.stuck && !wait.stuck.byPerson) letGo(wait);
			return look(id);
		}
		const stuck = stick(id, { agent, problem, byPerson, inChat: true, ends: false });
		look(id);
		if (!stuck || byPerson) return;
		const kept = await keeps(agent, problem);
		if (!kept || wait.stuck !== stuck) return;
		// Its agent says what went wrong, but not that it's for want of the internet.
		wait.stuck = { ...stuck, problem: kept === offline ? offline : problem, ends: true };
		look(id);
	}
	chats.onRest(rest);

	/** Someone added, changed, replied to or took back a comment, or one came back. */
	function hear(id: string) {
		const wait = waitOf(id);
		const ready = readyIn(id).map(asIs);
		if (ready.join('\n') !== wait.ready.join('\n')) {
			wait.ready = ready;
			wait.at = performance.now();
			const { stuck } = wait;
			if (!stuck) return;
			// What nobody can tell the end of is tried again with something new, and never by itself. What
			// has one is looked at only while there are any that wait for it.
			const isOver = stuck.ends
				? !prototypes.commentsOf(id)?.some(isWaiting)
				: ready.some((one) => !stuck.of.includes(one));
			if (isOver) wait.stuck = undefined;
		}
	}
	const hearAll = () => {
		for (const id of prototypes.ids()) hear(id);
		look(...prototypes.ids());
	};
	const leaves = [prototypes.follow(hearAll), prototypes.unsent.follow(hearAll, true)];

	/** The person was told that they go by themselves, or shows that they know. */
	function tell() {
		if (!remembers.told) startOver();
		remembers.told = true;
		look(...waits.keys());
	}

	return {
		/** A window says what someone's in the middle of there, or that they're done. */
		doing(id: string, { window, what, is, version, turn }: Doing) {
			const wait = waitOf(id);
			const key = `${window} ${what}`;
			const was = wait.doing.get(key);
			if (was && was.turn >= turn) return;
			const at = performance.now();
			for (const [one, { at: last }] of wait.doing) {
				if (at - last > leftAfter) wait.doing.delete(one);
			}
			wait.doing.set(key, { is, version, turn, at });
			// Words about one version hold back what's on that alone. Once there are none, or they're about
			// another, the time starts over.
			if (!version || !is || (was?.is && was.version !== version)) wait.at = at;
			look(id);
		},
		/** Those that didn't go are tried again, now or once the agent is done. */
		tryAgain(id: string) {
			const wait = waitOf(id);
			wait.now = new Set(readyIn(id).map(idOf));
			wait.stuck = undefined;
			tell();
		},
		tell,
		/** The agent picked in the chat, which gets them from now on. */
		pick(agent: AgentId) {
			if (agent === picked) return;
			picked = agent;
			for (const wait of waits.values()) if (wait.stuck && isPast(wait.stuck)) letGo(wait);
			look(...waits.keys());
		},
		/** Calls `follower` with how they all stand, as JSON, now and after each change, until the function it gives back is called. */
		follow(follower: (now: string) => void) {
			followers.add(follower);
			if (!isSeen) startOver();
			isSeen = true;
			look(...waits.keys());
			for (const [id, wait] of waits) lookAgain(id, wait);
			follower(nowAll());
			return () => followers.delete(follower);
		},
		close() {
			over = true;
			clearTimeout(timer);
			for (const leave of leaves) leave();
		},
	};
}
