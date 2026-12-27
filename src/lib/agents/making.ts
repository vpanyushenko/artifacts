// What comes of one message: the next step of the version it's on, or of each one it names, and new
// versions beside them. Its agent makes them one at a time, and each is looked over and saved as it's
// ready. So whatever ends the message after that, those stay.
import type { Finished, Planned } from '../core/draft.ts';
import { firstLetter } from '../core/letters.ts';
import type { Prototypes } from '../core/prototypes.ts';
import { mostAtOnce, type Start } from '../core/work.ts';
import type { Look } from '../guide/check.ts';
import type { AgentEvent } from './agent.ts';
import { nextChange, nextVersion } from './brief.ts';
import { lookOver } from './look-over.ts';
import { hasCome, storyOf } from './turns.ts';
import type { Made, Problem, Turn } from './types.ts';

type End = AgentEvent & { type: 'end' };

/** What's said to its agent: `quiet` when what it answers is to the app, not to the person. */
export type Words = { text: string; pictures?: Uint8Array[]; quiet?: boolean };

/** A page that's finished, and the version it's of: what a new one is, or the step `from` which one changed. */
export type Ready = Finished & { version?: string; is?: string; from?: number };

type Setting = {
	prototypes: Prototypes;
	id: string;
	turn: Turn;
	start: Start;
	/** Opens a page for the check. Without it, pages are kept as their agent leaves them. */
	look?: Look;
	/** Comes when the person stops the agent, or the app closes. */
	signal: AbortSignal;
	/** Sends its agent the person's message. */
	begin: () => Promise<End>;
	ask: (words: Words) => Promise<End>;
	/** Keeps what's finished where it outlives the app, until it's `made`. */
	keep: (ready?: Ready) => Promise<void>;
	/** Keeps a step that was made. */
	made: (step: Made) => Promise<void>;
	/** The message is answered as far as it's done: called after each version its agent is done with. */
	answered: () => Promise<unknown>;
	/** Whether the app has closed, so nothing more is saved. */
	isOver: () => boolean;
};

/** Gives how it ended. */
export async function make(setting: Setting): Promise<End> {
	const { prototypes, id, turn, start, look, signal, begin, ask, keep, made, answered, isOver } =
		setting;
	/** The version whose page is index.html. */
	const own = start.on?.version ?? firstLetter;
	const draftOf = (letter: string) => prototypes.draft(id, letter === own ? undefined : letter);
	const pageOf = async (letter: string) => (await draftOf(letter).read())?.page;
	const fileOf = (letter: string) => (letter === own ? 'index.html' : `${letter}.html`);

	/** The version it's changing, which is its own at first: its page before that, and its step. */
	let changing: { letter: string; was?: string; from?: number } | undefined = {
		letter: own,
		was: await pageOf(own),
	};
	/**
	 * The versions it's done with, whatever came of them, and before it was cut short too, when it's asked
	 * again; and those it was asked for: each one once.
	 */
	const over = new Set((turn.had ?? []).map(({ version }) => version));
	const asked = new Set<string>();
	/** Those that were left to change when it was cut short. */
	const left = (turn.left ?? []).map((letter): Planned => ({ letter, changes: true }));
	/** How many pieces were said before it was last asked. */
	let heard = 0;
	/** How many more new versions this message can make. */
	let room = mostAtOnce;
	/** What cut a page's check short that whatever its agent is asked next meets too. */
	let met: Problem | undefined;

	/** What its agent said it makes, and what was left to it. */
	async function planNow(): Promise<Planned[]> {
		const plan = await prototypes.plan(id);
		return [...plan, ...left.filter((one) => !plan.some(({ letter }) => letter === one.letter))];
	}

	const isToDo = ({ letter, changes }: Planned) =>
		!over.has(letter) && !asked.has(letter) && (changes || room > 0);

	/** What keeps it from going on to the next: the person's Stop, or what that one would meet too. */
	function cutBy(): End | undefined {
		if (signal.aborted) return { type: 'end', how: 'stopped' };
		return met && { type: 'end', how: 'failed', problem: met };
	}

	/** Those of the plan it's still to change, for when it's cut short. */
	function keepLeft(plan: Planned[]) {
		const left = plan.filter(({ letter, changes }) => changes && !over.has(letter));
		if (left.length) turn.left = left.map(({ letter }) => letter);
		else delete turn.left;
	}

	/** Looks over and saves the page of `letter`: a new version, or the next step of the one it's changing. */
	async function finish(letter: string, planned: string[], is?: string) {
		const isNew = letter !== changing?.letter && letter !== own;
		over.add(letter);
		if (isNew) room -= 1;
		const version = isNew ? prototypes.letterFor(id, letter, planned) : letter;
		const from = isNew ? undefined : changing?.from;
		const draft = draftOf(letter);
		const page = await draft.read();
		if (!page || !version) return;
		const hold = (now: Finished) => keep({ ...now, version, is, from });
		let unchecked = met;
		if (look && !met) {
			const about = { look, draft, finished: page, file: fileOf(letter), signal };
			unchecked = await lookOver({
				...about,
				keep: hold,
				ask: ({ text, pictures }) => ask({ text, pictures, quiet: true }),
			});
			if (unchecked?.lasts) met = unchecked;
		} else await hold(page);
		const last = (await draft.read()) ?? page;
		// It's kept as finished, and saved when the app opens again.
		if (isOver()) return;
		const story = storyOf(turn, { version, from });
		const at = await prototypes.save(id, version, last.page, { is, ...story });
		const said = turn.said.length;
		await made({ ...at, said, ...(from && { from }), ...(unchecked && { unchecked }) });
	}

	/** It was to change that one, and didn't: what it said since it was asked is why. */
	function leave(letter: string) {
		over.add(letter);
		const at = prototypes.newest(id, letter);
		const said = turn.said.length;
		const says = said > heard ? turn.said.at(-1) : undefined;
		if (at) turn.same = [...(turn.same ?? []), { ...at, said, ...(says && { says }) }];
	}

	/** The pages it finished since the last time, the one it was changing first. */
	async function finishAll(plan: Planned[]) {
		const ready: string[] = [];
		if (changing && !over.has(changing.letter)) {
			const { letter, was } = changing;
			const page = await pageOf(letter);
			// Its own is among those it says it changes, and it said why there was nothing to. When it said
			// nothing, it's asked.
			const isNamed = plan.some((one) => one.letter === letter && one.changes);
			const isTold = isNamed && turn.said.length > heard;
			if (page !== undefined && page !== was) ready.push(letter);
			else if (asked.has(letter) || isTold) leave(letter);
		}
		const changes = plan.filter((one) => one.changes).map(({ letter }) => letter);
		const drafted = (await prototypes.drafted(id)).filter(
			(one) => one !== own && !over.has(one) && !changes.includes(one),
		);
		ready.push(...drafted.slice(0, room));
		keepLeft(plan);
		const planned = plan.map(({ letter }) => letter);
		const of = new Set([...over, ...ready, ...planned]).size;
		for (const letter of ready) {
			if (isOver()) return;
			const one = plan.find((other) => other.letter === letter);
			const isThere = prototypes.newest(id, letter) !== undefined;
			if (of > 1) turn.making = { version: letter, at: over.size + 1, of, changes: isThere };
			await finish(letter, planned, isThere ? undefined : one?.is);
		}
	}

	/** The next of the plan it's still to make. One to change that was removed by now is passed over. */
	async function upNext(plan: Planned[]): Promise<Planned | undefined> {
		for (const one of plan) {
			if (!isToDo(one)) continue;
			const { letter, changes } = one;
			if (!changes) {
				changing = letter === own ? { letter } : undefined;
				return one;
			}
			const at = await prototypes.change(id, letter);
			if (at) {
				// What its own page was changed from is the step the message is on.
				const from = letter === own ? undefined : at.step;
				changing = { letter, was: await pageOf(letter), from };
				return one;
			}
			over.add(letter);
			turn.removed = [...(turn.removed ?? []), letter];
			keepLeft(plan);
		}
	}

	let end = await begin();
	while (end.how === 'done' && !isOver()) {
		const plan = await planNow();
		await finishAll(plan);
		if (isOver()) break;
		const cut = plan.some(isToDo) ? cutBy() : undefined;
		const next = cut ? undefined : await upNext(plan);
		// When all it did is say which versions it changes, that's no answer yet. After each one it's done
		// with, there can be more of it.
		if (hasCome(turn) || !(next || cut)) await answered();
		if (cut) return cut;
		if (!next) break;
		const { letter, is, changes } = next;
		asked.add(letter);
		heard = turn.said.length;
		const of = new Set([...over, ...plan.map((one) => one.letter)]).size;
		turn.making = { version: letter, at: over.size + 1, of, changes };
		await keep();
		const file = fileOf(letter);
		const ready = turn.made ?? [];
		end = await ask({
			text: changes
				? nextChange(letter, file, ready, Boolean(turn.comments))
				: nextVersion({ letter, is }, file, ready),
		});
	}
	return end;
}
