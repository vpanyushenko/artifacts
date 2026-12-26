import type { AgentId, Turn } from './types.ts';

/** The most of an earlier conversation that's handed on, in characters. */
const most = 20_000;

/**
 * The turns `agent` hasn't heard of: those since its own last one, or every one when its own
 * conversation is gone.
 */
function unheard(turns: Turn[], agent: AgentId, remembers: boolean): Turn[] {
	const last = remembers ? turns.findLastIndex((turn) => turn.agent === agent && turn.began) : -1;
	return turns.slice(last + 1).filter((turn) => turn.began);
}

/**
 * What an agent is sent: the person's words, after what was said while it wasn't there, and before
 * which version its page is.
 */
export function brief(turns: Turn[], turn: Turn, remembers: boolean, version?: number): string {
	const before = turns.slice(0, turns.indexOf(turn));
	const missed = unheard(before, turn.agent, remembers)
		.map(({ ask, said, state }) => {
			const answer = state === 'stopped' ? '(They stopped this.)' : (said.at(-1) ?? '(None.)');
			return `The person: ${ask}\nThe answer: ${answer}`;
		})
		.join('\n\n')
		.slice(-most);
	return [
		missed && `What was said here before, which you weren't there for:\n\n${missed}\n\nNow:`,
		turn.ask,
		version
			? `(index.html is version ${version}, as they see it now.)`
			: '(They have no version yet.)',
	]
		.filter(Boolean)
		.join('\n\n');
}
