// A conversation's turns: how they're kept, their order, and what the history says of each step.
import { asSent, lastOf } from '../core/comment.ts';
import { firstLetter, readAt } from '../core/letters.ts';
import { atName } from '../core/step.ts';
import type { At, Comment, Story, Unchanged } from '../core/types.ts';
import type { AgentId, Made, Problem, Turn } from './types.ts';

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

/** Whether something came of a turn: a step, or a version it was to change that its agent left as it was. */
export const hasCome = ({ made, same }: Turn) => Boolean(made?.length || same?.length);

/**
 * Whether it can be asked again as it is. Comments alone that nothing came of are the person's to send
 * again from the prototype instead.
 */
export const canAskAgain = (turn: Turn) => Boolean(turn.ask || turn.rest || hasCome(turn));

/**
 * `turn` once more, on the step `on`: what's left of it, when something came of it before it was cut
 * short. It has an id of its own then.
 */
export function anewOf(turn: Turn, id: string, agent: AgentId, on?: At): Turn {
	const { ask, comments = [], left, rest = turn.id } = turn;
	const all = [...(turn.had ?? []), ...(turn.made ?? []), ...(turn.same ?? [])];
	const had = all.map(({ version, step }) => ({ version, step }));
	// As they were sent. What came of them so far is told with the turn before.
	const its = comments.map(({ was, ...one }) => asSent(one));
	return {
		id: hasCome(turn) ? id : turn.id,
		ask,
		agent,
		on,
		state: 'waiting',
		said: [],
		...(had.length && { had }),
		...(left && { left }),
		...(!ask && { comments: its, rest }),
	};
}

/**
 * What waits is held, so nothing starts that the person didn't see start. A message of comments alone
 * goes: they're the person's to send again from the prototype. Gives the ids of those.
 */
export function hold(turns: Turn[]): string[] {
	const gone = turns.filter(
		(turn) => !canAskAgain(turn) && (turn.state === 'waiting' || turn.state === 'held'),
	);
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
 * The older step a comment is for, or nothing for its version's newest. One made on an older step is for
 * that, and one made as an agent was changing that step for what came of it. So it never takes away
 * what a newer step has, unless the person went back for that.
 */
export function olderOf(turns: Turn[], comment: Pick<Comment, 'version' | 'step' | 'newest'>) {
	const { version, step, newest } = comment;
	if (!newest) return;
	const hasNext = turns.some(({ on, made = [] }) =>
		made.some((one) => {
			const from = one.from ?? (on?.version === version ? on.step : undefined);
			return one.version === version && one.step > newest && from === step;
		}),
	);
	return hasNext ? undefined : step;
}

/**
 * Which versions a turn was to change and didn't, for where there's no chat to say it. Those it did
 * change show it in the switch between versions.
 */
export function unchangedOf({ same = [], removed = [], left = [] }: Turn): Unchanged | undefined {
	if (!same.length && !removed.length && !left.length) return;
	return { same: same.map(({ version, step, says }) => ({ version, step, says })), removed, left };
}

/** The most the history says of what was asked, and of what was done, in characters. */
const most = 90;

function inALine(text: string) {
	const words = text.replace(/\s+/g, ' ').trim();
	return words.length > most ? `${words.slice(0, most - 1).trimEnd()}…` : words;
}

/** What a turn asked for. In quotes, as what was done stands under it. */
function askedOf({ ask, comments = [] }: Turn): string | undefined {
	const [first] = comments;
	const words = inALine(ask || (first && lastOf(first).words) || '');
	const said = words ? `“${words}”` : first && 'A drawing';
	const more = ask ? 0 : comments.length - 1;
	return said && `${said}${more > 0 ? `, and ${more} more` : ''}`;
}

/**
 * What the history says of a step `turn` makes once `count` pieces are said: all of them, until it's
 * kept. As in the chat, the last one tells of it, when that was said since the version before was
 * ready. Several that were ready at once are told of together.
 */
export function storyOf(turn: Turn, count = turn.said.length): Story {
	const others = [...(turn.made ?? []), ...(turn.same ?? [])].map(({ said }) => said);
	const from = Math.max(0, ...others.filter((said) => said < count));
	return { asked: askedOf(turn), did: inALine(turn.said.slice(from, count).at(-1) ?? '') };
}

/** The same for every step they made, by the step's name. */
export const allStories = (turns: Turn[]): Record<string, Story> =>
	Object.fromEntries(
		turns.flatMap((turn) =>
			(turn.made ?? []).map((one) => [atName(one), storyOf(turn, one.said)] as const),
		),
	);
