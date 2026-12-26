import { resolve } from '$app/paths';

/** Where a browser shows a prototype on its own, by its id, and an older version of it. */
export const addressOf = (id: string, older?: number) =>
	`${resolve('/open/[id]', { id: encodeURIComponent(id) })}${older ? `?version=${older}` : ''}`;
