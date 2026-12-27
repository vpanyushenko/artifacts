import { randomBytes } from 'node:crypto';
import type { Marked, TakenPage } from '../frame/picture.ts';
import { pageToDraw } from '../frame/script.ts';
import type { Rect } from './types.ts';

/**
 * Opens the page this server has at `path`, in a window of that size, and gives a PNG of its `area`
 * once its `window.drawn` settles. It takes a browser, so whoever starts the server brings it.
 */
export type Draw = (page: {
	path: string;
	width: number;
	height: number;
	area: Rect;
	/**
	 * For a JPEG in place of that, of a page as still as it can be: how many pixels one of the page's
	 * takes, and whether it's on a dark system.
	 */
	still?: { scale: number; dark: boolean };
}) => Promise<Uint8Array>;

/** How much of the page shows around what's marked. */
const margin = 40;
const least = { width: 320, height: 200 };

/** What's marked and some of what's around it, in whole pixels, within the screen. */
function areaAround(mark: Rect, screen: { width: number; height: number }): Rect {
	const side = (at: number, length: number, most: number, min: number) => {
		const wide = Math.min(most, Math.max(min, length + 2 * margin));
		const from = Math.min(Math.max(0, at + length / 2 - wide / 2), most - wide);
		return [Math.floor(from), Math.floor(wide)] as const;
	};
	const [x, width] = side(mark.x, mark.width, screen.width, least.width);
	const [y, height] = side(mark.y, mark.height, screen.height, least.height);
	return { x, y, width, height };
}

export function keepDrawings(draw: Draw | undefined) {
	const pages = new Map<string, { page: TakenPage; mark: Marked }>();
	let last: Promise<unknown> = Promise.resolve();
	const take = async (
		page: TakenPage,
		mark: Marked,
		screen: { width: number; height: number },
	): Promise<Uint8Array | undefined> => {
		if (!draw) return;
		const key = randomBytes(24).toString('base64url');
		pages.set(key, { page, mark });
		try {
			return await draw({
				path: `/drawing/${key}`,
				...screen,
				area: areaAround(mark.rect, screen),
			});
		} finally {
			pages.delete(key);
		}
	};
	return {
		/** One at a time: each opens a window. */
		draw: (...what: Parameters<typeof take>) => {
			const next = last.then(() => take(...what));
			last = next.catch(() => undefined);
			return next;
		},
		page(key: string, nonce: string) {
			const drawing = pages.get(key);
			return drawing && pageToDraw(drawing.page, drawing.mark, nonce);
		},
	};
}
