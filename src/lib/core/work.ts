// An agent's work on a prototype, from the message it's asked with to the steps and versions that come
// of it, and what the feed says of it meanwhile.
import {
	draftStep,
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
import type { At, Became, Came, Prototype, Trouble, Version } from './types.ts';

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
	/**
	 * Those an agent is at work on: the step it started from, the version it's `changing` now, its name,
	 * and the message's id.
	 */
	const working = new Map<string, { on?: At; changing?: string; by?: string; of?: string }>();
	/**
	 * The versions that were `there` as that work began, and every letter `used` by then: whatever else
	 * its agent makes is new.
	 */
	const had = new Map<string, { there: string[]; used: string[] }>();
	/** What came first of each prototype's last message. */
	const came = new Map<string, Came>();
	/** Why nothing came of it, until the next. */
	const troubles = new Map<string, Trouble>();
	/** What became of the versions its last message was to change, when it named any but the open one. */
	const became = new Map<string, Became>();
	/** What each step was asked for with, by the step's name. */
	const said = new Map<string, Record<string, string>>();

	const does = {
		/**
		 * Opens a prototype's draft for the agent `by` to work in, for the message `of`: from the step
		 * `asked`, or from the first version's newest without one. Nothing, when that version was removed.
		 */
		async work(id: string, by: string, of: string, asked?: At) {
			await refresh();
			const all = versionsOf(id);
			const on = asked ?? newest(id);
			const version = all.find(({ letter }) => letter === on?.version);
			if (on && !version) return;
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
			working.set(id, { on, changing: on?.version, by, of });
			had.set(id, { there: all.map(({ letter }) => letter), used });
			came.delete(id);
			troubles.delete(id);
			became.delete(id);
			await refresh();
			return { folder, start };
		},
		/**
		 * Its agent goes on to change the version `letter`: that one's newest step is its page in the draft
		 * now, unless it's the one the work began from, whose page is there. Gives that step, or nothing
		 * when the version was removed.
		 */
		async change(id: string, letter: string): Promise<At | undefined> {
			await refresh();
			const at = newest(id, letter);
			const work = working.get(id);
			if (!at || !work) return;
			if (letter !== work.on?.version) await draftStep(root, id, at);
			working.set(id, { ...work, changing: letter });
			await refresh();
			return at;
		},
		/**
		 * What's being made there, of the version `letter` or else of the one it began from: where its page
		 * is served, what there is now, and how to put it back.
		 */
		draft: (id: string, letter?: string) => ({
			path: `/page/${keyOf(id)}/draft${letter ? `-${letter}` : ''}`,
			read: () => readFinished(root, id, letter),
			put: (finished: Finished) => keepFinished(root, id, finished, letter),
		}),
		/**
		 * What its agent said it makes, what it has made among it: new versions, and changes to those there
		 * were. One there was that it only gave its few words is neither. One removed before the work began
		 * can be among the changes, to be told of as gone.
		 */
		async plan(id: string): Promise<Planned[]> {
			const { there = [], used = [] } = had.get(id) ?? {};
			const all = (await readPlan(root, id)).map((one) => ({
				...one,
				changes: one.changes && used.includes(one.letter),
			}));
			const fresh = all.filter(({ letter, changes }) => !changes && !there.includes(letter));
			const most = fresh.slice(0, mostAtOnce);
			return all.filter((one) => one.changes || most.includes(one));
		},
		/** The new versions there's a page of in the draft. */
		async drafted(id: string) {
			const there = had.get(id)?.there ?? [];
			return (await readDrafted(root, id)).filter((letter) => !there.includes(letter));
		},
		/**
		 * The letter a new version gets: the one its agent gave it, or when a removed one had that, the
		 * next that's neither another's nor `planned` for one.
		 */
		letterFor(id: string, given: string, planned: string[]) {
			const used = lettersOf(id);
			return used.includes(given) ? nextLetters([...used, ...planned], 1)[0] : given;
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
			// Its pages stay, for Undo: a first step now would be written over one of them.
			if (!last && lettersOf(id).includes(letter)) throw new Error(`${letter} was removed.`);
			const to = { version: letter, step: (last?.step ?? 0) + 1 };
			if (is) await writeNote(root, id, letter, (note) => ({ ...note, is }));
			if (!(await writeStep(root, id, to, page))) throw new Error('Its folder is gone.');
			if (asked) said.set(id, { ...said.get(id), [atName(to)]: asked });
			const work = working.get(id);
			if (work?.of && !came.has(id)) came.set(id, { of: work.of, from: work.on, to });
			// Others can still be to come, and this one can be removed meanwhile.
			if (work?.changing === letter) working.set(id, { ...work, changing: undefined });
			await refresh();
			return to;
		},
		/** What each step was asked for with, by the step's name, as the prototype's conversation has it. */
		async tellSaid(id: string, all: Record<string, string>) {
			said.set(id, all);
			await refresh();
		},
		/**
		 * Ends that work. `trouble` is why nothing came of it, or not all, and `all` what became of the
		 * versions it was to change, when it named any but the open one.
		 */
		async rest(id: string, trouble?: Trouble, all?: Became) {
			if (trouble) troubles.set(id, trouble);
			if (all) became.set(id, all);
			working.delete(id);
			await refresh();
		},
	};

	return {
		does,
		/** A new prototype has nobody at it yet, and someone about to be. */
		begin: (id: string) => working.set(id, {}),
		/** The version an agent is changing there. */
		on: (id: string) => working.get(id)?.changing,
		saidOf: (id: string, at: At) => said.get(id)?.[atName(at)],
		/** What the feed says of it. */
		now: (id: string): Pick<Prototype, 'working' | 'by' | 'on' | 'came' | 'trouble' | 'became'> => {
			const { by, changing } = working.get(id) ?? {};
			return {
				working: working.has(id),
				by,
				on: changing,
				came: came.get(id),
				trouble: troubles.get(id),
				became: became.get(id),
			};
		},
	};
}
