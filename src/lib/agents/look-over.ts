// Before what an agent made is shown as a version, it sees its page as each size draws it, with what
// the check found, and puts it right.
import type { Finished } from '../core/draft.ts';
import type { Prototypes } from '../core/prototypes.ts';
import { type Checked, check, type Look } from '../guide/check.ts';
import { type Shown, showing } from '../guide/report.ts';
import type { AgentEvent } from './agent.ts';
import type { Problem } from './types.ts';

/** The most times one turn's page goes back to its agent. */
const most = 2;

export const stopped: Problem = { says: 'You stopped it.' };
const lost: Problem = { says: "Its agent couldn't go on with the conversation." };
const unseen: Problem = { says: "The app couldn't open the page." };

type Setting = {
	look: Look;
	draft: ReturnType<Prototypes['draft']>;
	/** The page's file in the draft, as its agent knows it. */
	file: string;
	/** What its agent has finished. */
	finished: Finished;
	/** Comes when the person stops the agent. */
	signal: AbortSignal;
	/** Keeps what's finished where it outlives the app, before the agent changes it. */
	keep: (finished: Finished) => Promise<void>;
	/** Shows its agent what was seen of its page, and gives how that ended. */
	ask: (shown: Shown) => Promise<AgentEvent & { type: 'end' }>;
};

/**
 * What the agent had finished is never lost to this: whatever cuts it short, the draft is then the
 * last page it finished, none half changed, with what it had said of the comments on it. Gives what
 * cut it short.
 */
export async function lookOver(setting: Setting): Promise<Problem | undefined> {
	const { look, draft, file, signal, keep, ask } = setting;
	let { finished } = setting;
	let cut: Problem | undefined;
	try {
		let before: Checked | undefined;
		await keep(finished);
		for (let time = 1; time <= most; time++) {
			const seen = await check(look, draft.path, signal);
			// It has seen its pictures by now, and what was found is put right.
			if (before && !seen.findings.length) break;
			// What it said of the comments is of the page they're on.
			const answered = finished.answers !== undefined && file === 'index.html';
			const end = await ask(showing(seen, before, { answered, file }));
			before = seen;
			if (end.how !== 'done') {
				cut = end.how === 'failed' ? end.problem : end.how === 'lost' ? lost : stopped;
				break;
			}
			const now = await draft.read();
			if (!now) break;
			const isChanged = now.page !== finished.page;
			finished = { page: now.page, answers: now.answers ?? finished.answers };
			await keep(finished);
			if (!isChanged) break;
		}
	} catch (error) {
		cut = signal.aborted ? stopped : unseen;
		if (!signal.aborted) console.error('Could not look a page over:', error);
	}
	const now = await draft.read();
	if (now?.page !== finished.page || now.answers !== finished.answers) await draft.put(finished);
	return cut;
}
