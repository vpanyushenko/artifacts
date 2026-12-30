import { signing } from '../signing.svelte.ts';
import { say } from './say.ts';

/** Takes a version off its prototype, or brings it back. Gives why not, when it couldn't be. */
async function setRemoved(prototype: string, version: string, removed: boolean) {
	const failed = 'Check that artifacts is open, then try again.';
	try {
		const address = `/prototypes/${encodeURIComponent(prototype)}/versions/${version}`;
		const answer = await signing.fetch(address, {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ removed }),
			signal: AbortSignal.timeout(20_000),
		});
		const says: unknown = await answer.json();
		if (!answer.ok) return typeof says === 'string' ? says : failed;
	} catch {
		return failed;
	}
}

/** Removes it, with Undo, which calls `onback` once it's there again. Whether it's removed. */
export async function removeVersion(prototype: string, version: string, onback: () => void) {
	const why = await setRemoved(prototype, version, true);
	if (why) {
		say(`${version} wasn’t removed. ${why}`);
		return false;
	}
	// The notice goes as its Undo is pressed, so when that fails, what says so has one again.
	const undo = async () => {
		const why = await setRemoved(prototype, version, false);
		if (why) say(`${version} isn’t back. ${why}`, undo);
		else onback();
	};
	say(`${version} is removed`, undo);
	return true;
}
