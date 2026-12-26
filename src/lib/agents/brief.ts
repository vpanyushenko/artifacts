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

/** The version an agent's page starts as, and the newest there is. Neither, before the first. */
export type Start = { from?: number; newest?: number };

function pageNow({ from, newest }: Start) {
	if (!from) return '(They have no version yet.)';
	if (from === newest) return `(index.html is version ${from}, as they see it now.)`;
	return `(index.html is version ${from} again: the one they have open, and want changed. There are newer ones, up to version ${newest}, and they stay as they are. Nothing done after version ${from} is in this page. Don't bring any of it back unless they ask.)`;
}

/**
 * What an agent is sent: the person's words, after what was said while it wasn't there, and before
 * which version its page is.
 */
export function brief(turns: Turn[], turn: Turn, remembers: boolean, start: Start): string {
	const before = turns.slice(0, turns.indexOf(turn));
	const missed = unheard(before, turn.agent, remembers)
		.map(({ ask, from, said, state }) => {
			const answer = cut[state] ?? said.at(-1) ?? '(None.)';
			return `The person${from ? `, on version ${from}` : ''}: ${ask}\nThe answer: ${answer}`;
		})
		.join('\n\n')
		.slice(-most);
	return [
		missed &&
			`What was said here before, some of which you may not have heard:\n\n${missed}\n\nNow:`,
		turn.ask,
		pageNow(start),
	]
		.filter(Boolean)
		.join('\n\n');
}
