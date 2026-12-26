// Before what an agent made is shown as a version, it sees its page as each size draws it, with what
// the check found, and puts it right.
import type { Prototypes } from '../core/prototypes.ts';
import { type Checked, check, type Look } from '../guide/check.ts';
import { type Shown, showing } from '../guide/report.ts';
import type { AgentEvent } from './agent.ts';
import type { Problem } from './types.ts';

/** The most times one turn's page goes back to its agent. */
const most = 2;

type Setting = {
	look: Look;
	draft: ReturnType<Prototypes['draft']>;
	/** Comes when the person stops the agent. */
	signal: AbortSignal;
	/** Shows its agent what was seen of its page, and gives how that ended. */
	ask: (shown: Shown) => Promise<AgentEvent & { type: 'end' }>;
};

/**
 * What the agent had finished is never lost to this: cut short, by the person or by a limit, the
 * page is put back as it was before that look. Gives what cut it short, unless it was the person.
 */
export async function lookOver({
	look,
	draft,
	signal,
	ask,
}: Setting): Promise<Problem | undefined> {
	let before: Checked | undefined;
	for (let time = 1; time <= most; time++) {
		const page = await draft.read();
		if (!page?.trim()) return;
		let seen: Checked;
		try {
			seen = await check(look, draft.path, signal);
		} catch (error) {
			if (!signal.aborted) console.error('Could not look a page over:', error);
			return;
		}
		// It has seen its pictures by now, and what was found is put right.
		if (before && !seen.findings.length) return;
		const end = await ask(showing(seen, before));
		before = seen;
		const now = await draft.read();
		const isWhole = end.how === 'done' && now?.trim();
		if (!isWhole && now !== page) await draft.put(page);
		if (end.how === 'failed') return end.problem;
		if (!isWhole || now === page) return;
	}
}
