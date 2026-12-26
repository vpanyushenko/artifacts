import type { Prototype } from '#lib/core/types.ts';
import type { Item } from '#lib/kit/Menu.svelte';
import { ago } from './ago.ts';

/** A prototype's versions as a menu lists them, newest first, `older` the one that shows when it isn't the newest. */
export function versionItems(
	versions: Prototype['versions'],
	older: number | undefined,
	now: number,
): Item[] {
	const newest = versions.at(-1)?.number;
	/** The newest is said to be. An older one has its time alone, which then starts the line. */
	const about = (number: number, saved: number) => {
		const then = ago(saved, now);
		if (number === newest) return `The newest, ${then}`;
		return then.charAt(0).toUpperCase() + then.slice(1);
	};
	return versions.toReversed().map(({ number, saved }) => ({
		id: String(number),
		label: `Version ${number}`,
		checked: number === (older ?? newest),
		detail: about(number, saved),
	}));
}
