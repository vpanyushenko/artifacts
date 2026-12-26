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

/**
 * How far in on a stage it is, and where. A spot on it is in the stage's own pixels, from its top left.
 * What's out of sight is kept in stages, not pixels, so the same place shows as the stage's size changes.
 */
export class Zoom {
	/** How many times as big as the whole of it. */
	#by = $state(1);
	/** What's out of sight at the left and at the top. */
	#left = $state(0);
	#top = $state(0);
	readonly #stage: () => { width: number; height: number };
	/** Which corner has the way back: the right one, but while someone zooms in on what's there. */
	#side = $state<'right' | 'left'>('right');
	/** What a glide ends at, and what draws it. */
	#to = 1;
	#frame = 0;

	constructor(stage: () => { width: number; height: number }) {
		this.#stage = stage;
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

	/** Where a spot of the whole of it is now. */
	place(x: number, y: number) {
		const { width, height } = this.#stage();
		return { x: x * this.#by - this.#left * width, y: y * this.#by - this.#top * height };
	}

	#set(by: number, left: number, top: number) {
		this.#by = by;
		this.#left = within(left, 0, by - 1);
		this.#top = within(top, 0, by - 1);
		if (by === 1) this.#side = 'right';
	}

	/** Zooms to `by`, with what's at a spot staying there. */
	#around(x: number, y: number, by: number) {
		const { width, height } = this.#stage();
		if (!width || !height) return;
		const on = (at: number, was: number) => ((at + was) * by) / this.#by - at;
		this.#set(by, on(x / width, this.#left), on(y / height, this.#top));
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
		const { width, height } = this.#stage();
		// Around the one spot that's where it was in the whole of it.
		const at = (out: number) => out / (this.#by - 1);
		this.#glide(at(this.#left) * width, at(this.#top) * height, 1);
	}

	/** All of it at once, as for another size. */
	reset() {
		this.#stop();
		this.#set(1, 0, 0);
		this.#to = 1;
	}

	/** Does what was asked at a spot. Gives what of a move is left at the edge, for the page to scroll. */
	hear(asked: Zooming): { dx: number; dy: number } | undefined {
		if ('key' in asked) {
			if (asked.key === '0') {
				this.leave();
				return;
			}
			const { width, height } = this.#stage();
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
		const { width, height } = this.#stage();
		const isThere = x > width - corner.width && y > height - corner.height;
		this.#side = isThere ? 'left' : 'right';
	}

	#move(dx: number, dy: number) {
		const { width, height } = this.#stage();
		const [left, top] = [this.#left, this.#top];
		this.#set(this.#by, left + dx / width, top + dy / height);
		const rest = (by: number, went: number) => (Math.abs(by - went) < 0.01 ? 0 : by - went);
		return {
			dx: rest(dx, (this.#left - left) * width),
			dy: rest(dy, (this.#top - top) * height),
		};
	}

	/** Moves no further than it takes to have `rect` in sight, or the start of one that's bigger. */
	reveal({ x, y, width, height }: Rect) {
		if (!this.isIn) return;
		const stage = this.#stage();
		const by = (from: number, length: number, all: number) => {
			const end = all - margin;
			if (from < margin || length > end - margin) return from - margin;
			return Math.max(0, from + length - end);
		};
		this.#stop();
		this.#move(by(x, width, stage.width), by(y, height, stage.height));
	}
}
