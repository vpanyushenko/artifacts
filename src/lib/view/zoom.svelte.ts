import { prefersReducedMotion } from 'svelte/motion';
import type { Rect } from '../core/types.ts';
import type { Zooming } from '../frame/zooming.ts';

/** As far in as it goes. At 1 all of it shows, which is as far out. */
const most = 4;
/** What a press of a key zooms by. */
const step = 1.25;
/** As the kit's `--motion-duration-base` and about its `--motion-ease-out`. */
const glide = { ms: 200, ease: (at: number) => 1 - (1 - at) ** 4 };
/** What's shown somewhere stays this far from the stage's edges, in pixels. */
const margin = 40;
/** What the way back takes of a corner, and some room around it. */
const corner = { width: 150, height: 90 };

const within = (value: number, least: number, highest: number) =>
	Math.max(least, Math.min(highest, value));

type Size = { width: number; height: number };
type Room = {
	stage: Size;
	/** How big the screen is with all of it in sight, in the stage's middle. */
	whole: Size;
};

/**
 * How far in on a screen it is, and where. A spot is in the stage's own pixels, from its top left. Only
 * the screen grows: the gray beside it is never wider than it is with all of the screen in sight.
 */
export class Zoom {
	/** How many times as big as the whole of it. */
	#by = $state(1);
	/** What of the screen is in the stage's middle, as parts of its size, so a new size keeps the place. */
	#middle = $state.raw({ x: 0.5, y: 0.5 });
	readonly #room: () => Room;
	/** Which corner has the way back: the right one, but while someone zooms in on what's there. */
	#side = $state<'right' | 'left'>('right');
	/** What a glide ends at, and what draws it. */
	#to = 1;
	#frame = 0;

	constructor(room: () => Room) {
		this.#room = room;
	}

	get by() {
		return this.#by;
	}

	/** Whether it's zoomed in, by enough to see. */
	get isIn() {
		return this.#by > 1.01;
	}

	get side() {
		return this.#side;
	}

	get percent() {
		return Math.round(this.#by * 100);
	}

	/** Where the screen's top left is. */
	get from() {
		const { stage, whole } = this.#room();
		const start = (stage: number, whole: number, middle: number) => {
			const gray = (stage - whole) / 2;
			const length = whole * this.#by;
			return within(stage / 2 - middle * length, stage - gray - length, gray);
		};
		return {
			x: start(stage.width, whole.width, this.#middle.x),
			y: start(stage.height, whole.height, this.#middle.y),
		};
	}

	#set(by: number, x: number, y: number) {
		const { stage, whole } = this.#room();
		if (!whole.width || !whole.height) return;
		this.#by = by;
		this.#middle = {
			x: (stage.width / 2 - x) / (whole.width * by),
			y: (stage.height / 2 - y) / (whole.height * by),
		};
		if (by === 1) this.#side = 'right';
	}

	/** Zooms to `by`, with what's at a spot staying there. */
	#around(x: number, y: number, by: number) {
		const { from } = this;
		const start = (at: number, was: number) => at - ((at - was) * by) / this.#by;
		this.#set(by, start(x, from.x), start(y, from.y));
	}

	#stop() {
		cancelAnimationFrame(this.#frame);
		this.#to = this.#by;
	}

	#glide(x: number, y: number, to: number) {
		cancelAnimationFrame(this.#frame);
		this.#to = to;
		if (prefersReducedMotion.current) {
			this.#around(x, y, to);
			return;
		}
		const from = this.#by;
		const began = performance.now();
		const draw = (now: number) => {
			const at = within((now - began) / glide.ms, 0, 1);
			this.#around(x, y, at < 1 ? from * (to / from) ** glide.ease(at) : to);
			if (at < 1) this.#frame = requestAnimationFrame(draw);
		};
		this.#frame = requestAnimationFrame(draw);
	}

	/** Back to all of it. */
	leave() {
		if (this.#by === 1) return;
		const { stage, whole } = this.#room();
		const { from } = this;
		// Around the one spot that's where it was in the whole of it.
		const spot = (stage: number, whole: number, start: number) =>
			(((stage - whole) / 2) * this.#by - start) / (this.#by - 1);
		this.#glide(
			spot(stage.width, whole.width, from.x),
			spot(stage.height, whole.height, from.y),
			1,
		);
	}

	/** All of it at once, as for another size. */
	reset() {
		this.#by = 1;
		this.#side = 'right';
		this.#stop();
	}

	/** Does what was asked at a spot. Gives what of a move is left at the edge, for the page to scroll. */
	hear(asked: Zooming): { dx: number; dy: number } | undefined {
		if ('key' in asked) {
			if (asked.key === '0') {
				this.leave();
				return;
			}
			const { width, height } = this.#room().stage;
			const to = within(this.#to * (asked.key === '+' ? step : 1 / step), 1, most);
			if (to !== this.#to) this.#glide(width / 2, height / 2, to);
			return;
		}
		this.#stop();
		if ('by' in asked) {
			this.#keepClear(asked.x, asked.y);
			this.#around(asked.x, asked.y, within(this.#by * asked.by, 1, most));
			this.#to = this.#by;
			return;
		}
		return this.#move(asked.dx, asked.dy);
	}

	/**
	 * Picks the way back's corner as someone begins to zoom in: not the one under the pointer, so that a
	 * press there is on what was zoomed in on. It stays there until all of it shows again.
	 */
	#keepClear(x: number, y: number) {
		if (this.isIn) return;
		const { width, height } = this.#room().stage;
		const isThere = x > width - corner.width && y > height - corner.height;
		this.#side = isThere ? 'left' : 'right';
	}

	/** Moves it as long as more of it is out of sight that way, and gives what's left of that. */
	#move(dx: number, dy: number) {
		const { stage, whole } = this.#room();
		const { from } = this;
		const along = (start: number, by: number, stage: number, whole: number) => {
			if (by < 0) return Math.min(start - by, Math.max(start, 0));
			return Math.max(start - by, Math.min(start, stage - whole * this.#by));
		};
		const x = along(from.x, dx, stage.width, whole.width);
		const y = along(from.y, dy, stage.height, whole.height);
		this.#set(this.#by, x, y);
		const rest = (by: number, went: number) => (Math.abs(by - went) < 0.01 ? 0 : by - went);
		return { dx: rest(dx, from.x - x), dy: rest(dy, from.y - y) };
	}

	/** Moves no further than it takes to have `rect` in sight, or the start of one that's bigger. */
	reveal({ x, y, width, height }: Rect) {
		if (!this.isIn) return;
		const { stage } = this.#room();
		const by = (from: number, length: number, all: number) => {
			const end = all - margin;
			if (from < margin || length > end - margin) return from - margin;
			return Math.max(0, from + length - end);
		};
		this.#stop();
		this.#move(by(x, width, stage.width), by(y, height, stage.height));
	}
}
