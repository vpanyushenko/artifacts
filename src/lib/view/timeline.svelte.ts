import { prefersReducedMotion } from 'svelte/motion';
import type { Step } from '../core/types.ts';
import { within } from './within.ts';

/** How long it takes to go about two thirds of what's left, in milliseconds. */
const pace = 80;
/** Further than this it begins nearer: at that speed nobody sees the ones between, and each has a picture to draw. */
const farthest = 6;
/** This near it's there: less than a pixel of the way. */
const there = 0.0015;
/** A push goes on to the next step from this much of one, or else falls back. Longer ones end at the nearest. */
const enough = 0.15;

/**
 * Going through a version's steps in History. A place is a step's among them, oldest first, from 0. Between
 * two steps it has a part.
 */
export class Timeline {
	/** Whether the steps stand as cards, or are about to. */
	#isOpen = $state(false);
	/** Whether any of it is to be seen still, as on its way back. */
	#isShown = $state(false);
	#at = $state(0);
	#to = $state(0);
	/** How far they're out of the page's own place: not at 0, and wholly at 1. */
	#out = $state(0);
	#isMoving = $state(false);
	/** Whether fingers have hold of it, and where they took it. */
	#held = $state<number>();
	#last = 0;
	#frame = 0;
	/** The step in front once it's still, for its page to be there in place of its picture. */
	looked = $state.raw<Step>();

	get isOpen() {
		return this.#isOpen;
	}

	get isShown() {
		return this.#isShown;
	}

	/** What's in front. With less motion there's nothing between two steps. */
	get at() {
		return prefersReducedMotion.current ? Math.round(this.#at) : this.#at;
	}

	get out() {
		return this.#out;
	}

	/** The step it goes to, or is nearest to while it's pushed. */
	get front() {
		return this.#held === undefined ? this.#to : Math.round(this.#at);
	}

	get isStill() {
		return !this.#isMoving && this.#held === undefined;
	}

	/** Opens at that place, among as many steps. */
	open(at: number, count: number) {
		this.#last = count - 1;
		if (!this.#isShown) this.#at = at;
		this.#to = at;
		this.looked = undefined;
		this.#held = undefined;
		this.#isOpen = true;
		this.#isShown = true;
		this.#move();
	}

	/** Goes back into its place with that one in front. */
	close(at: number) {
		if (!this.#isOpen) return;
		this.#isOpen = false;
		this.#held = undefined;
		this.#to = within(at, 0, this.#last);
		this.#at = within(this.#at, this.#to - farthest, this.#to + farthest);
		this.#move();
	}

	/** Takes it away, once it's back in its place, or at once where there's nothing to go back to. */
	end() {
		cancelAnimationFrame(this.#frame);
		this.#frame = 0;
		this.#out = 0;
		this.#isMoving = false;
		this.#held = undefined;
		this.#isOpen = false;
		this.#isShown = false;
		this.looked = undefined;
	}

	/** Goes on among another version's steps, with nothing on its way between them. */
	turn(at: number, count: number) {
		this.#last = count - 1;
		this.#at = at;
		this.#to = at;
		this.#held = undefined;
	}

	/** There are that many steps now. */
	has(count: number) {
		this.#last = count - 1;
		if (this.#to > this.#last) this.go(this.#last);
	}

	go(to: number) {
		if (!this.#isOpen) return;
		this.#held = undefined;
		this.#to = within(to, 0, this.#last);
		this.#at = within(this.#at, this.#to - farthest, this.#to + farthest);
		this.#move();
	}

	/** Moves with the fingers, by so much of a step. */
	push(by: number) {
		if (!this.#isOpen) return;
		this.#held ??= this.#at;
		this.#at = within(this.#at + by, 0, this.#last);
	}

	/** The fingers let go, at a speed in steps a millisecond. It settles on a whole step. */
	rest(speed = 0) {
		const held = this.#held;
		if (held === undefined) return;
		const by = this.#at + speed * 60 - held;
		const steps = Math.abs(by) > enough ? Math.max(1, Math.round(Math.abs(by))) : 0;
		this.go(Math.round(held) + steps * Math.sign(by));
	}

	#move() {
		if (prefersReducedMotion.current) {
			this.#at = this.#to;
			this.#out = this.#isOpen ? 1 : 0;
			return;
		}
		this.#isMoving = true;
		if (this.#frame) return;
		let was = performance.now();
		const draw = (now: number) => {
			const part = 1 - Math.exp(-Math.max(0, now - was) / pace);
			was = Math.max(was, now);
			const next = (from: number, to: number) =>
				Math.abs(to - from) < there ? to : from + (to - from) * part;
			const isHeld = this.#held !== undefined;
			const out = this.#isOpen ? 1 : 0;
			if (!isHeld) this.#at = next(this.#at, this.#to);
			this.#out = next(this.#out, out);
			if (this.#out === out && (isHeld || this.#at === this.#to)) {
				this.#frame = 0;
				this.#isMoving = false;
			} else this.#frame = requestAnimationFrame(draw);
		};
		this.#frame = requestAnimationFrame(draw);
	}
}
