import type { Opened } from '#lib/view/opened.ts';
import { resolve } from '$app/paths';

/** Where a browser shows a prototype on its own, by its id: a version of it, and an older step of that. */
export function addressOf(id: string, { version, step }: Partial<Opened> = {}) {
	const what = [version && `version=${version}`, step && `step=${step}`].filter(Boolean).join('&');
	return `${resolve('/open/[id]', { id: encodeURIComponent(id) })}${what && `?${what}`}`;
}
