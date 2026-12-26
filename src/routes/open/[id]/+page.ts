import { firstLetter, isLetter } from '#lib/core/letters.ts';
import type { Opened } from '#lib/view/opened.ts';
import type { PageLoad } from './$types';

/** What an address names. One from before there could be several versions says a step alone, as `version`. */
function readOpened(search: URLSearchParams): Opened | undefined {
	const named = search.get('version');
	const version = isLetter(named) ? named : firstLetter;
	const step = Number(search.get('step') ?? (isLetter(named) ? undefined : named));
	if (!isLetter(named) && !(step > 0)) return;
	return { version, step: Number.isSafeInteger(step) && step > 0 ? step : undefined };
}

/**
 * The address says which prototype, version and step show. The browser reads it by itself, so Back and
 * Forward work while the app is closed too.
 */
export const load: PageLoad = ({ data, params, url }) => ({
	...data,
	id: params.id,
	opened: readOpened(url.searchParams),
});
