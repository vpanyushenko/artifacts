// An agent's work on a prototype, from the message it's asked with to the steps and versions that come
// of it, and what the feed says of it meanwhile.
import {
	type Finished,
	keepFinished,
	openDraft,
	type Planned,
	readFinished,
	readPlan,
} from './draft.ts';
import { readAnswers, readDrafted, readStep, writeNote, writeStep } from './folder.ts';
import { firstLetter, nextLetters } from './letters.ts';
import { atName } from './step.ts';
import type { At, Came, Prototype, Trouble, Version } from './types.ts';

/** What an agent begins from. */
export type Start = {
	/** The step its page is, or nothing before there's one. */
	on?: At;
	/** The number of that version's newest step. */
	newest?: number;
	/** The other versions there are, each at its newest step. */
	others: (At & { is?: string })[];
	/** The letters new versions get, in their order. */
	next: string[];
};

/** The most new versions one message makes. */
export const mostAtOnce = 6;

type Setting = {
	root: string;
	/** The key that a prototype's pages are served by. */
	keyOf: (id: string) => string;
	versionsOf: (id: string) => Version[];
	/** Every letter a version ever had there. */
	lettersOf: (id: string) => string[];
	/** The newest step of a version, or of the first. */
	newest: (id: string, letter?: string) => At | undefined;
	refresh: () => Promise<void>;
};

export function keepWork({ root, keyOf, versionsOf, lettersOf, newest, refresh }: Setting) {
	/** Those an agent is at work on: the step it started from, its name, and the message's id. */
	const working = new Map<string, { on?: At; by?: string; of?: string }>();
	/** What came first of each prototype's last message. */
	const came = new Map<string, Came>();
	/** Why nothing came of it, until the next. */
	const troubles = new Map<string, Trouble>();
	/** What each step was asked for with, by the step's name. */
	const said = new Map<string, Record<string, string>>();

	const does = {
		/**
		 * Opens a prototype's draft for the agent `by` to work in, for the message `of`: from the step
		 * `asked`, or from the first version's newest without one.
		 */
		async work(id: string, by: string, of: string, asked?: At) {
			await refresh();
			const all = versionsOf(id);
			const on = asked ?? newest(id);
			const version = all.find(({ letter }) => letter === on?.version);
			if (on && !version?.steps.some(({ number }) => number === on.step)) {
				throw new Error(`${atName(on)} is gone.`);
			}
			const others = all.flatMap(({ letter, is, steps }) => {
				const step = steps.at(-1)?.number;
				return letter === on?.version || !step ? [] : [{ version: letter, step, is }];
			});
			const used = lettersOf(id);
			const start: Start = {
				on,
				newest: version?.steps.at(-1)?.number,
				others,
				// Before there's any, its page is the first, and new ones come after that.
				next: nextLetters(used.length ? used : [firstLetter], mostAtOnce),
			};
			const folder = await openDraft(root, id, on, others);
			working.set(id, { on, by, of });
			came.delete(id);
			troubles.delete(id);
			await refresh();
			return { folder, start };
		},
		/**
		 * What's being made there, of the new version `letter` or else of the one it began from: where its
		 * page is served, what there is now, and how to put it back.
		 */
		draft: (id: string, letter?: string) => ({
			path: `/page/${keyOf(id)}/draft${letter ? `-${letter}` : ''}`,
			read: () => readFinished(root, id, letter),
			put: (finished: Finished) => keepFinished(root, id, finished, letter),
		}),
		/** The new versions its agent said it makes. One there is already isn't new. */
		async plan(id: string): Promise<Planned[]> {
			const there = versionsOf(id).map(({ letter }) => letter);
			const plan = await readPlan(root, id);
			return plan.filter(({ letter }) => !there.includes(letter)).slice(0, mostAtOnce);
		},
		/** Those there's a page of in the draft. */
		async drafted(id: string) {
			const there = versionsOf(id).map(({ letter }) => letter);
			return (await readDrafted(root, id)).filter((letter) => !there.includes(letter));
		},
		/** The letter a new version gets: the one its agent gave it, or the next when a removed one had that. */
		letterFor(id: string, given: string) {
			const used = lettersOf(id);
			return used.includes(given) ? nextLetters(used, 1)[0] : given;
		},
		/** What its agent wrote of the comments it was sent. */
		answers: (id: string) => readAnswers(root, id),
		/**
		 * Saves `page` as a version's next step, or as a new version, unless it's the newest already.
		 * `is` says what a new one is, and `asked` what was asked for.
		 */
		async save(
			id: string,
			letter: string,
			page: string,
			{ is, asked }: { is?: string; asked?: string } = {},
		): Promise<At> {
			await refresh();
			const last = newest(id, letter);
			if (last && page === (await readStep(root, id, last))) return last;
			const to = { version: letter, step: (last?.step ?? 0) + 1 };
			if (is) await writeNote(root, id, letter, (note) => ({ ...note, is }));
			if (!(await writeStep(root, id, to, page))) throw new Error('Its folder is gone.');
			if (asked) said.set(id, { ...said.get(id), [atName(to)]: asked });
			const { on, of } = working.get(id) ?? {};
			if (of && !came.has(id)) came.set(id, { of, from: on, to });
			await refresh();
			return to;
		},
		/** What each step was asked for with, by the step's name, as the prototype's conversation has it. */
		async tellSaid(id: string, all: Record<string, string>) {
			said.set(id, all);
			await refresh();
		},
		/** Ends that work. `trouble` is why nothing came of it. */
		async rest(id: string, trouble?: Trouble) {
			if (trouble) troubles.set(id, trouble);
			working.delete(id);
			await refresh();
		},
	};

	return {
		does,
		/** A new prototype has nobody at it yet, and someone about to be. */
		begin: (id: string) => working.set(id, {}),
		/** The version an agent is changing there. */
		on: (id: string) => working.get(id)?.on?.version,
		saidOf: (id: string, at: At) => said.get(id)?.[atName(at)],
		/** What the feed says of it. */
		now: (id: string): Pick<Prototype, 'working' | 'by' | 'on' | 'came' | 'trouble'> => {
			const { by, on } = working.get(id) ?? {};
			return {
				working: working.has(id),
				by,
				on: on?.version,
				came: came.get(id),
				trouble: troubles.get(id),
			};
		},
	};
}
