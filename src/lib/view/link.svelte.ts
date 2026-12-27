import { readParts, readRect } from '../core/comment.ts';
import type { Rect } from '../core/types.ts';
import type { Asks, Found, Picked, Place, Scrolls, Spot, Told } from '../frame/messages.ts';
import type { Zooming } from '../frame/zooming.ts';

type Fields = Record<string, unknown>;

const fieldsOf = (value: unknown): Fields =>
	typeof value === 'object' && value !== null ? (value as Fields) : {};

/** How long the page may take to answer: it can be busy, or stuck. */
const longest = 3000;

function readSpot(value: unknown): Spot {
	const { x, y } = fieldsOf(value);
	const read = (at: unknown) => (Number.isFinite(Number(at)) ? Number(at) : 0);
	return { x: read(x), y: read(y) };
}

const readPlace = (value: unknown): Place =>
	readRect(value) ?? (value === 'gone' ? 'gone' : 'hidden');

function readFound(value: unknown): Found | undefined {
	const { name, rect } = fieldsOf(value);
	const read = readRect(rect);
	return typeof name === 'string' && read ? { name: name.slice(0, 120), rect: read } : undefined;
}

function readPicked(value: unknown): Picked | undefined {
	const { on, over, scroll } = fieldsOf(value);
	const parts = readParts(on);
	const rect = readRect(over);
	return parts && rect ? { on: parts, over: rect, scroll: readSpot(scroll) } : undefined;
}

function readZooming(value: unknown): Zooming | undefined {
	const { by, key, dx, dy } = fieldsOf(value);
	if (key === '+' || key === '-' || key === '0') return { key };
	if (typeof by === 'number') return by > 0 && by < 100 ? { ...readSpot(value), by } : undefined;
	const { x, y } = readSpot({ x: dx, y: dy });
	return { ...readSpot(value), dx: x, dy: y };
}

/** What the page says unasked, read into what can be used of it. */
function readTold(value: unknown): Told {
	const { places, scrolls, outside, pressed, held, key, zooming } = fieldsOf(value);
	const zoomed = zooming === undefined ? undefined : readZooming(zooming);
	return {
		...(places !== undefined && {
			places: Object.fromEntries(
				Object.entries(fieldsOf(places)).map(([id, place]) => [id, readPlace(place)]),
			),
		}),
		...(Array.isArray(scrolls) && {
			scrolls: scrolls.slice(0, 30).map((scroll) => ({
				selector: String(fieldsOf(scroll).selector ?? ''),
				main: fieldsOf(scroll).main === true,
				...readSpot(scroll),
			})),
		}),
		...(outside === true && { outside }),
		...(typeof held === 'boolean' && { held }),
		...(typeof pressed === 'boolean' && { pressed }),
		...(typeof key === 'string' && { key }),
		...(zoomed && { zooming: zoomed }),
	};
}

/**
 * Talks with the script in a prototype's page. The prototype's own scripts can take its place, so
 * everything it says is checked, and an answer may never come.
 */
export class Link {
	/** Where the followed comments are now. Undefined until the page has first said. */
	places = $state.raw<Record<string, Place>>();
	readonly #port: MessagePort;
	readonly #reveal: (rect: Rect) => void;
	readonly #waiting = new Map<number, (answer: unknown) => void>();
	#asked = 0;

	/** `reveal` hears where in the page something was stepped to or shown, to have it in sight. */
	constructor(port: MessagePort, hear: (told: Told) => void, reveal: (rect: Rect) => void) {
		this.#port = port;
		this.#reveal = reveal;
		port.onmessage = ({ data }) => {
			const { id, answer } = fieldsOf(data);
			if (typeof id === 'number') this.#settle(id, answer);
			else {
				const told = readTold(data);
				if (told.places) this.places = told.places;
				hear(told);
			}
		};
	}

	#settle(id: number, answer: unknown) {
		this.#waiting.get(id)?.(answer);
		this.#waiting.delete(id);
	}

	#ask<Ask extends keyof Asks>(ask: Ask, ...[about]: Parameters<Asks[Ask]>): Promise<unknown> {
		this.#asked += 1;
		const id = this.#asked;
		return new Promise((done) => {
			this.#waiting.set(id, done);
			setTimeout(() => this.#settle(id, undefined), longest);
			this.#port.postMessage({ id, ask, about });
		});
	}

	at = async (spot: Spot) => readFound(await this.#ask('at', spot));
	async step(by: 1 | -1) {
		const found = readFound(await this.#ask('step', by));
		if (found) this.#reveal(found.rect);
		return found;
	}
	pick = async (what: Parameters<Asks['pick']>[0]) => readPicked(await this.#ask('pick', what));
	scroll = (by: Parameters<Asks['scroll']>[0]) => void this.#ask('scroll', by);
	go = (scrolls: Scrolls) => this.#ask('go', scrolls);
	/** Where it is once shown. Nothing when it can't be, as in a dialog that's closed. */
	async show(on: Parameters<Asks['show']>[0]) {
		const rect = readRect(await this.#ask('show', on));
		if (rect) this.#reveal(rect);
		return rect;
	}
	zooms = (now: Parameters<Asks['zooms']>[0]) => void this.#ask('zooms', now);
	painted = () => this.#ask('painted');
	follow = (comments: Parameters<Asks['follow']>[0]) => void this.#ask('follow', comments);
	/** The page as it is now, as text to send on. */
	async take(): Promise<string | undefined> {
		const page = await this.#ask('take');
		return typeof page === 'string' ? page : undefined;
	}

	close() {
		this.#port.close();
		for (const id of this.#waiting.keys()) this.#settle(id, undefined);
	}
}

/** `rect` of the page, on a screen shown at `scale`. */
export const scaled = (rect: Rect, scale: number): Rect => ({
	x: rect.x * scale,
	y: rect.y * scale,
	width: rect.width * scale,
	height: rect.height * scale,
});
