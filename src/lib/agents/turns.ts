// A conversation's turns: how they're kept, their order, and what each step was asked for with.
import { firstLetter, readAt } from '../core/letters.ts';
import { atName } from '../core/step.ts';
import type { At } from '../core/types.ts';
import type { Problem, Turn } from './types.ts';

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
 * What was asked while `turn` was at work, of the step it began from, is of the one it made of that
 * version: an "and also".
 */
export function moveOn(turns: Turn[], { on, made = [] }: Turn) {
	const next = made.findLast(({ version }) => version === (on?.version ?? firstLetter));
	if (!next) return;
	const { version, step } = next;
	for (const one of turns) if (!one.began && isSame(one.on, on)) one.on = { version, step };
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
