// Where a step's picture is served, which the view asks for and the server reads.
import type { Scrolls } from '../frame/messages.ts';

/** How a step's page is drawn: how big its screen is, in CSS pixels, how big one of those is, and whether it's on a dark system. */
export type Shot = { width: number; height: number; scale: number; dark: boolean };

/** As much as an address takes without being too long for anyone. */
const longest = 2000;

/** The picture of the step whose page is at `page`, with what `scrolls` in it as far down as here. */
export function pictureOf(page: string, { width, height, scale, dark }: Shot, scrolls: Scrolls) {
	const [path, saved] = page.split('?');
	const about = new URLSearchParams(saved);
	about.set('at', `${width}x${height}x${scale}`);
	if (dark) about.set('dark', '');
	const moved = scrolls.filter(({ x, y }) => x || y);
	const some = [moved, moved.filter(({ main }) => main)].find(
		(all) => all.length && encodeURIComponent(JSON.stringify(all)).length < longest,
	);
	if (some) about.set('scrolls', JSON.stringify(some));
	return `${path}/picture?${about}`;
}

/** Whether it's a size some screen has, and not one that takes all there is to draw. */
const isDrawable = ({ width, height, scale }: Shot) =>
	Math.min(width, height) >= 50 &&
	Math.max(width, height) <= 8000 &&
	scale >= 0.25 &&
	scale <= 3 &&
	width * height * scale ** 2 <= 40_000_000;

function readScrolls(text: string | null): Scrolls | undefined {
	if (!text) return [];
	try {
		const all: unknown = JSON.parse(text);
		if (!Array.isArray(all) || all.length > 30) return;
		return all.map(({ selector, x, y, main }) => ({
			selector: String(selector),
			x: Number(x) || 0,
			y: Number(y) || 0,
			main: main === true,
		}));
	} catch {}
}

const pictureAddress = /^(\/page\/[\w-]+\/[A-Z]{1,2}\d+)\/picture\?(.+)$/;

/** What an address asks for, or nothing when it's another's. `page` is where that step's page is. */
export function readPictureAddress(url = '') {
	const [, path, query] = url.match(pictureAddress) ?? [];
	if (!path) return;
	const about = new URLSearchParams(query);
	const [, width, height, scale] = about.get('at')?.match(/^(\d+)x(\d+)x([\d.]+)$/) ?? [];
	const shot: Shot = {
		width: Number(width),
		height: Number(height),
		scale: Number(scale),
		dark: about.has('dark'),
	};
	const scrolls = readScrolls(about.get('scrolls'));
	const isAsked = isDrawable(shot) && scrolls;
	return { page: `${path}?saved=${about.get('saved')}`, ...(isAsked && { shot, scrolls }) };
}
