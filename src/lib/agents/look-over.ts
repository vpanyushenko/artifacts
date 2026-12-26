// Before what an agent made is shown as a version, it sees its page as each size draws it, with what
// the check found, and puts it right.
import type { Prototypes } from '../core/prototypes.ts';
import { type Checked, check, type Look } from '../guide/check.ts';
import { type Shown, showing } from '../guide/report.ts';
import type { AgentEvent } from './agent.ts';
import type { Problem } from './types.ts';

/** The most times one turn's page goes back to its agent. */
const most = 2;

const stopped: Problem = { says: 'You stopped it.' };
const lost: Problem = { says: "Its agent couldn't go on with the conversation." };
const unseen: Problem = { says: "The app couldn't open the page." };

type Setting = {
	look: Look;
	draft: ReturnType<Prototypes['draft']>;
	/** The page its agent has finished. */
	page: string;
	/** Comes when the person stops the agent. */
	signal: AbortSignal;
	/** Keeps a finished page where it outlives the app, before the agent changes it. */
	keep: (page: string) => Promise<void>;
	/** Shows its agent what was seen of its page, and gives how that ended. */
	ask: (shown: Shown) => Promise<AgentEvent & { type: 'end' }>;
};

/**
 * What the agent had finished is never lost to this: whatever cuts it short, the draft is then the
 * last page it finished, none half changed. Gives what cut it short.
 */
export async function lookOver(setting: Setting): Promise<Problem | undefined> {
	const { look, draft, signal, keep, ask } = setting;
	let { page } = setting;
	let cut: Problem | undefined;
	try {
		let before: Checked | undefined;
		await keep(page);
		for (let time = 1; time <= most; time++) {
			const seen = await check(look, draft.path, signal);
			// It has seen its pictures by now, and what was found is put right.
			if (before && !seen.findings.length) break;
			const end = await ask(showing(seen, before));
			before = seen;
			if (end.how !== 'done') {
				cut = end.how === 'failed' ? end.problem : end.how === 'lost' ? lost : stopped;
				break;
			}
			const now = await draft.read();
			if (!now?.trim() || now === page) break;
			page = now;
			await keep(page);
		}
	} catch (error) {
		cut = signal.aborted ? stopped : unseen;
		if (!signal.aborted) console.error('Could not look a page over:', error);
	}
	if ((await draft.read()) !== page) await draft.put(page);
	return cut;
}
