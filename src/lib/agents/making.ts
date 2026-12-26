// What comes of one message: the next step of the version it's on, new versions beside it, or both. Its
// agent makes them one at a time, and each is looked over and saved as it's ready. So whatever ends the
// message after that, those stay.
import type { Finished } from '../core/draft.ts';
import { firstLetter } from '../core/letters.ts';
import type { Prototypes } from '../core/prototypes.ts';
import { mostAtOnce, type Start } from '../core/work.ts';
import type { Look } from '../guide/check.ts';
import type { AgentEvent } from './agent.ts';
import { nextVersion } from './brief.ts';
import { lookOver } from './look-over.ts';
import { saidOf } from './turns.ts';
import type { Problem, Turn } from './types.ts';

type End = AgentEvent & { type: 'end' };

/** What's said to its agent: `quiet` when what it answers is to the app, not to the person. */
export type Words = { text: string; pictures?: Uint8Array[]; quiet?: boolean };

/** A page that's finished, and the version it's of. */
export type Ready = Finished & { version?: string; is?: string };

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
	/** Keeps what's finished where it outlives the app, or with nothing that there's none any more. */
	keep: (ready?: Ready) => Promise<void>;
	/** The message itself is answered. What's still to be made of it is new versions. */
	answered: () => Promise<unknown>;
	/** Whether the app has closed, so nothing more is saved. */
	isOver: () => boolean;
};

/** Gives how it ended. */
export async function make(setting: Setting): Promise<End> {
	const { prototypes, id, turn, start, look, signal, begin, ask, keep, answered, isOver } = setting;
	/** The version whose page is index.html. */
	const own = start.on?.version ?? firstLetter;
	const before = (await prototypes.draft(id).read())?.page;
	/** The files it finished, by letter, and the versions it was asked for: each one once. */
	const finished = new Set<string>();
	const asked = new Set<string>();
	/** How many more new versions this message can make. */
	const room = () => mostAtOnce - [...finished].filter((one) => one !== own).length;

	/** Looks over and saves the page of `letter`, whose file is index.html when it's its own. */
	async function finish(letter: string, planned: string[], is?: string) {
		finished.add(letter);
		const file = letter === own ? undefined : letter;
		const version = file ? prototypes.letterFor(id, file, planned) : own;
		const draft = prototypes.draft(id, file);
		const page = await draft.read();
		if (!page || !version) return;
		const hold = (now: Finished) => keep({ ...now, version, is });
		let unchecked: Problem | undefined;
		if (look) {
			const about = { look, draft, finished: page, file: `${file ?? 'index'}.html`, signal };
			unchecked = await lookOver({
				...about,
				keep: hold,
				ask: ({ text, pictures }) => ask({ text, pictures, quiet: true }),
			});
		} else await hold(page);
		const last = (await draft.read()) ?? page;
		// It's kept as finished, and saved when the app opens again.
		if (isOver()) return;
		const at = await prototypes.save(id, version, last.page, { is, asked: saidOf(turn) });
		turn.made ??= [];
		turn.made.push({ ...at, said: turn.said.length, ...(unchecked && { unchecked }) });
		await keep();
	}

	/** The pages it finished since the last time, its own first. */
	async function finishAll(plan: { letter: string; is?: string }[]) {
		const now = (await prototypes.draft(id).read())?.page;
		const isChanged = now !== undefined && now !== before && !finished.has(own);
		const drafted = (await prototypes.drafted(id)).filter((one) => one !== own);
		const fresh = drafted.filter((one) => !finished.has(one)).slice(0, room());
		const ready = [...(isChanged ? [own] : []), ...fresh];
		const all = plan.map(({ letter }) => letter);
		const left = all.filter((one) => !finished.has(one));
		const of = finished.size + new Set([...ready, ...left]).size;
		for (const letter of ready) {
			if (isOver()) return;
			if (of > 1) turn.making = { version: letter, at: finished.size + 1, of };
			await finish(letter, all, plan.find((one) => one.letter === letter)?.is);
		}
	}

	let end = await begin();
	let isAnswered = false;
	while (end.how === 'done' && !isOver()) {
		const plan = await prototypes.plan(id);
		await finishAll(plan);
		if (isOver()) break;
		if (!isAnswered) await answered();
		isAnswered = true;
		const left = plan.filter(({ letter }) => !finished.has(letter) && !asked.has(letter));
		const [next] = left;
		if (!next || !room()) break;
		asked.add(next.letter);
		turn.making = {
			version: next.letter,
			at: finished.size + 1,
			of: finished.size + left.length,
		};
		await keep();
		const file = next.letter === own ? 'index.html' : `${next.letter}.html`;
		end = await ask({ text: nextVersion(next, file, turn.made ?? []) });
	}
	return end;
}
