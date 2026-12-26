// Before what an agent made is shown as a version, it sees its page as each size draws it, with what
// the check found, and puts it right.
import type { Prototypes } from '../core/prototypes.ts';
import { type Checked, check, type Look } from '../guide/check.ts';
import { report } from '../guide/report.ts';

/** The most times one turn's page goes back to its agent. */
const most = 2;

type Setting = {
	look: Look;
	draft: ReturnType<Prototypes['draft']>;
	/** Shows its agent the pictures, with `text`. Gives whether it finished what it did about them. */
	ask: (text: string, pictures: Uint8Array[]) => Promise<boolean>;
};

/**
 * What the agent had finished is never lost to this: cut short, by the person or by a limit, the
 * page is put back as it was before that look.
 */
export async function lookOver({ look, draft, ask }: Setting) {
	for (let time = 1; time <= most; time++) {
		const page = await draft.read();
		if (!page?.trim()) return;
		let seen: Checked;
		try {
			seen = await check(look, draft.path);
		} catch (error) {
			return console.error('Could not look a page over:', error);
		}
		// It has seen its pictures by now, and what was found is put right.
		if (time > 1 && !seen.findings.length) return;
		const finished = await ask(
			report(seen),
			seen.pictures.map(({ png }) => png),
		);
		const now = await draft.read();
		if (now === page) return;
		if (!finished || !now?.trim()) return draft.put(page);
	}
}
