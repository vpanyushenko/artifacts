import { stepName } from '../core/step.ts';
import { recall, tellComments, tellGone } from './sent.ts';
import type { AgentId, Turn } from './types.ts';

/** The most of an earlier conversation that's handed on, in characters. */
const most = 20_000;

/**
 * The turns `agent` may not have heard of: those since the last one it finished, or every one when
 * its own conversation is gone. One of its own that was cut short may never have reached it.
 */
function unheard(turns: Turn[], agent: AgentId, remembers: boolean): Turn[] {
	const last = remembers
		? turns.findLastIndex((one) => one.agent === agent && one.state === 'done')
		: -1;
	return turns.slice(last + 1).filter((turn) => turn.began);
}

/** What stands for the answer where nothing came of a turn, whatever was said on the way. */
const cut: { [state in Turn['state']]?: string } = {
	stopped: '(They stopped this, so nothing of it was kept.)',
	failed: "(This wasn't finished, so nothing of it was kept.)",
};

function missed({ ask, comments, gone, from, said, state }: Turn) {
	return [
		`The person${from ? `, on ${stepName(from)}` : ''}: ${ask || '(They sent comments alone.)'}`,
		comments?.length && `Their comments:\n${recall(comments)}`,
		state === 'done' && gone?.length && `Comments they deleted:\n${recall(gone)}`,
		`The answer: ${cut[state] ?? said.at(-1) ?? '(None.)'}`,
	]
		.filter(Boolean)
		.join('\n');
}

/** The version an agent's page starts as, and the newest there is. Neither, before the first. */
export type Start = { from?: number; newest?: number };

function pageNow({ from, newest }: Start) {
	if (!from) return '(They have no version yet.)';
	if (from === newest) return `(index.html is ${stepName(from)}, as they see it now.)`;
	return `(index.html is ${stepName(from)} again: the one they have open, and want changed. There are newer ones, up to ${stepName(newest ?? from)}, and they stay as they are. Nothing done after ${stepName(from)} is in this page. Don't bring any of it back unless they ask.)`;
}

/**
 * What an agent is sent: the person's words and comments, after what was said while it wasn't there,
 * and before which version its page is. `pictured` lists the comments whose pictures go with it.
 */
export function brief(
	turns: Turn[],
	turn: Turn,
	remembers: boolean,
	start: Start,
	pictured: string[],
): string {
	const earlier = unheard(turns.slice(0, turns.indexOf(turn)), turn.agent, remembers);
	// What a message that came to nothing told of deletes is still to be told.
	const cutShort = earlier.filter(({ state }) => state !== 'done');
	const gone = [...cutShort, turn].flatMap((one) => one.gone ?? []);
	const before = earlier.map(missed).join('\n\n').slice(-most);
	return [
		before &&
			`What was said here before, some of which you may not have heard:\n\n${before}\n\nNow:`,
		turn.ask,
		pageNow(start),
		gone.length > 0 && tellGone(gone),
		turn.comments?.length && tellComments(turn.comments, pictured),
	]
		.filter(Boolean)
		.join('\n\n');
}
