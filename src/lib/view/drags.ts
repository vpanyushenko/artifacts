import type { Attachment } from 'svelte/attachments';
import type { Spot } from '../frame/messages.ts';
import { sight } from './sight.svelte.ts';

/** How far a press can go and still be one, in pixels. A finger is less sure of it. */
const slackOf = (event: PointerEvent) => (event.pointerType === 'mouse' ? 4 : 9);
/** A press that stays this long is held, in milliseconds. */
const holdsFor = 500;
/** A click this soon after a drag or a hold is its end, and presses nothing. */
const echo = 400;

type Drag = {
	/** Whether one that sets out this way is its own. One that isn't is left alone to its end. */
	takes?: (by: Spot) => boolean;
	/** How far it went since the press, the same however far the window is zoomed in on. */
	onmove: (by: Spot, event: PointerEvent) => void;
	/** It's let go: `speed` is how fast it went down last, in pixels a millisecond. */
	onend: (speed: number) => void;
	/** It's taken away, as by the system. */
	oncancel: () => void;
	/** A press was held in one spot. */
	onhold?: () => void;
};

/** Has a finger, a pencil or a mouse drag what's in this element, whose own presses still work. */
export const drags =
	({ takes, onmove, onend, oncancel, onhold }: Drag): Attachment<HTMLElement> =>
	(node) => {
		const listening = new AbortController();
		const { signal } = listening;
		type Grip = Spot & { id: number; isMoving?: boolean; last: { y: number; at: number } };
		let grip: Grip | undefined;
		let speed = 0;
		let hold: ReturnType<typeof setTimeout> | undefined;
		let over = -Infinity;

		const leave = () => {
			clearTimeout(hold);
			grip = undefined;
		};
		const down = (event: PointerEvent) => {
			if (!event.isPrimary || event.button !== 0) return;
			const { pointerId: id, clientX: x, clientY: y, timeStamp: at } = event;
			grip = { id, x, y, last: { y, at } };
			// A finger's moves all come to what it began on. A mouse can be off a small button by its first one.
			const { target } = event;
			if (event.pointerType === 'mouse' && target instanceof Element) target.setPointerCapture(id);
			speed = 0;
			over = -Infinity;
			clearTimeout(hold);
			if (!onhold) return;
			hold = setTimeout(() => {
				leave();
				// Its end can be a long time coming, and is no press then either.
				over = Number.POSITIVE_INFINITY;
				onhold();
			}, holdsFor);
		};
		const move = (event: PointerEvent) => {
			if (grip?.id !== event.pointerId) return;
			const { scale } = sight.now;
			const by = { x: (event.clientX - grip.x) * scale, y: (event.clientY - grip.y) * scale };
			if (!grip.isMoving) {
				if (Math.hypot(by.x, by.y) < slackOf(event)) return;
				clearTimeout(hold);
				if (takes && !takes(by)) {
					// Let go off what it began on, a mouse presses nothing.
					const { target, pointerId, pointerType } = event;
					if (pointerType === 'mouse' && target instanceof Element) {
						target.releasePointerCapture(pointerId);
					}
					return leave();
				}
				grip.isMoving = true;
				// What it began on, as a button, loses it.
				node.setPointerCapture(grip.id);
			}
			const { y, at } = grip.last;
			if (event.timeStamp > at) speed = ((event.clientY - y) * scale) / (event.timeStamp - at);
			grip.last = { y: event.clientY, at: event.timeStamp };
			onmove(by, event);
		};
		const up = (event: PointerEvent) => {
			if (over === Number.POSITIVE_INFINITY) over = event.timeStamp;
			if (grip?.id !== event.pointerId) return;
			const { isMoving, last } = grip;
			leave();
			if (!isMoving) return;
			over = event.timeStamp;
			// Held still before it's let go, it isn't thrown.
			onend(event.timeStamp - last.at < 100 ? speed : 0);
		};
		const cancel = (event: PointerEvent) => {
			if (over === Number.POSITIVE_INFINITY) over = event.timeStamp;
			if (grip?.id !== event.pointerId) return;
			const { isMoving } = grip;
			leave();
			if (isMoving) oncancel();
		};
		const click = (event: MouseEvent) => {
			// A key's click has no count, nor has a screen reader's.
			if (!event.detail || event.timeStamp - over > echo) return;
			event.preventDefault();
			event.stopPropagation();
		};
		node.addEventListener('pointerdown', down, { signal });
		node.addEventListener('pointermove', move, { signal });
		node.addEventListener('pointerup', up, { signal });
		node.addEventListener('pointercancel', cancel, { signal });
		node.addEventListener('click', click, { signal, capture: true });
		return () => {
			leave();
			listening.abort();
		};
	};
