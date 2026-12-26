// A conversation's turns: how they're kept, their order, and what each step was asked for with.
import { firstLetter, readAt } from '../core/letters.ts';
import { atName } from '../core/step.ts';
import type { At, Became } from '../core/types.ts';
import type { Made, Problem, Turn } from './types.ts';

/** A turn from before there could be several versions, whose steps were numbers alone. */
type Kept = Turn & { from?: number; version?: number; unchecked?: Problem };

const withStep = <One extends At>(one: One): One => ({ ...one, ...readAt(one) });

/** A turn as it was kept. What it says of steps is of version A when it's from before there were more. */
export function readTurn({ from, version, unchecked, ...turn }: Kept): Turn {
	if (from) turn.on ??= { version: firstLetter, step: from };
	if (version) {
		const said = turn.said.length;
		turn.made ??= [{ version: firstLetter, step: version, said, ...(unchecked && { unchecked }) }];
	}
	if (turn.comments) turn.comments = turn.comments.map(withStep);
	if (turn.gone) turn.gone = turn.gone.map(withStep);
	return turn;
}

/** Puts a turn after those that are done or wait, before those that are held. */
export function place(turns: Turn[], turn: Turn) {
	const held = turns.findIndex(({ state }) => state === 'held');
	turns.splice(held < 0 ? turns.length : held, 0, turn);
}

/**
 * What waits is held, so nothing starts that the person didn't see start. A message of comments alone
 * goes: they're the person's to send again from the prototype. Gives the ids of those.
 */
export function hold(turns: Turn[]): string[] {
	const gone = turns.filter(({ ask, state }) => !ask && (state === 'waiting' || state === 'held'));
	for (const turn of gone) turns.splice(turns.indexOf(turn), 1);
	for (const turn of turns) if (turn.state === 'waiting') turn.state = 'held';
	return gone.map(({ id }) => id);
}

const isSame = (one?: At, other?: At) =>
	one?.version === other?.version && one?.step === other?.step;

/**
 * Keeps a step that `turn` made. What was asked meanwhile, of the step that one was changed from, is of
 * the new one: an "and also".
 */
export function addMade(turns: Turn[], turn: Turn, made: Made) {
	const { version, step, from } = made;
	turn.made = [...(turn.made ?? []), made];
	const left = turn.left?.filter((letter) => letter !== version);
	if (left?.length) turn.left = left;
	else delete turn.left;
	// Nothing was asked yet of a version that's new.
	if (!from && version !== (turn.on?.version ?? firstLetter)) return;
	const was = from ? { version, step: from } : turn.on;
	for (const one of turns) if (!one.began && isSame(one.on, was)) one.on = { version, step };
}

/**
 * What became of the versions a turn was to change, for where there's no chat to say it. Nothing when
 * it named none but the one it's on.
 */
export function becameOf(turn: Turn): Became | undefined {
	const { made = [], same = [], removed = [], left = [] } = turn;
	const isOther = made.some(({ from }) => from) || same.length || removed.length || left.length;
	if (!isOther) return;
	const at = ({ version, step }: At) => ({ version, step });
	return {
		made: made.map(at),
		same: same.map((one) => ({ ...at(one), says: one.says })),
		removed,
		left,
	};
}

/** The most of what was asked that the history says, in characters. */
const most = 90;

/** What a turn asked for, in a line. */
export function saidOf({ ask, comments = [] }: Turn): string {
	const words = (ask || comments[0]?.words || '').replace(/\s+/g, ' ').trim();
	const short = words.length > most ? `${words.slice(0, most - 1).trimEnd()}…` : words;
	const more = ask ? 0 : comments.length - 1;
	return more > 0 ? `${short}, and ${more} more` : short;
}

/** The same for every step they made, by the step's name. */
export const allSaid = (turns: Turn[]): Record<string, string> =>
	Object.fromEntries(
		turns.flatMap((turn) => (turn.made ?? []).map((one) => [atName(one), saidOf(turn)])),
	);
