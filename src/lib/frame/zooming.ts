import type { Spot } from './messages.ts';

/**
 * What a pinch, a wheel or a key asks of the view: to show what's around a spot `by` times as big, to
 * move what's zoomed in on, or a key that zooms.
 */
export type Zooming =
	(Spot & { by: number }) | (Spot & { dx: number; dy: number }) | { key: '+' | '-' | '0' };

type Watched = {
	/** What it's heard over. The keys are heard wherever the keyboard is. */
	over: Window | HTMLElement;
	/** Whether what's inside it hears of it after this, and only what this has no use for. */
	first?: boolean;
	/** Whether it's the view's: a pinch or a key, or else two fingers that move there. */
	takes: (isPinch: boolean, event: Event) => boolean;
	hear: (zooming: Zooming) => void;
};

/**
 * Hears what zooms, and keeps the browser from zooming its own page with it. The view uses it, and so
 * does each prototype's page, where it's sent as its own text (script.ts): it uses nothing outside
 * itself. Fingers on a screen are left to the browser. Gives what ends it.
 */
export function watchZooming({ over, first = false, takes, hear }: Watched) {
	const listening = new AbortController();
	const { signal } = listening;
	const listen = <Of extends Event>(
		on: Window | HTMLElement,
		name: string,
		does: (event: Of) => void,
		isFirst = false,
	) => {
		const heard = (event: Event) => {
			if (!event.defaultPrevented && !signal.aborted) does(event as Of);
		};
		if (isFirst) {
			on.addEventListener(name, heard, { capture: true, passive: false, signal });
			return;
		}
		// After every one of the page's own, which may have dealt with it: those come later than this.
		const goLast = () => {
			on.removeEventListener(name, heard);
			on.addEventListener(name, heard, { passive: false, signal });
		};
		on.addEventListener(name, goLast, { capture: true, passive: false, signal });
	};

	const wheel = (event: WheelEvent) => {
		const { clientX: x, clientY: y, ctrlKey, metaKey } = event;
		const isPinch = ctrlKey || metaKey;
		if (!takes(isPinch, event)) return;
		event.preventDefault();
		const line = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
		const [dx, dy] = [event.deltaX * line, event.deltaY * line];
		if (!isPinch) return hear({ x, y, dx, dy });
		// Chrome and Firefox tell of a pinch as a wheel with Control held, by a hundred times the logarithm
		// of how far the fingers went. A mouse's wheel goes in bigger steps, so it's held back.
		const far = dy / (ctrlKey ? 100 : 250);
		hear({ x, y, by: Math.exp(-Math.max(-0.4, Math.min(0.4, far))) });
	};
	listen(over, 'wheel', wheel, first);

	// Safari on a Mac tells of a pinch in events of its own, by how far the fingers went since it began.
	type Gesture = Event & { scale: number; clientX: number; clientY: number };
	let was: number | undefined;
	const begin = (event: Gesture) => {
		if (matchMedia('(pointer: coarse)').matches || !takes(true, event)) return;
		event.preventDefault();
		was = 1;
	};
	const change = (event: Gesture) => {
		// One the page took as it began is the page's to its end.
		if (was === undefined) return;
		event.preventDefault();
		const { clientX: x, clientY: y, scale } = event;
		if (scale > 0) hear({ x, y, by: scale / was });
		was = scale || was;
	};
	const end = () => {
		was = undefined;
	};
	listen(over, 'gesturestart', begin, first);
	listen(over, 'gesturechange', change, first);
	listen(over, 'gestureend', end, first);

	const keys = { '+': '+', '=': '+', '-': '-', '0': '0' } as const;
	const writes = 'input, select, textarea, [contenteditable]:not([contenteditable="false"])';
	listen(window, 'keydown', (event: KeyboardEvent) => {
		// The browser's own have Command or Control held.
		const { key, target, metaKey, ctrlKey, altKey } = event;
		if (!Object.hasOwn(keys, key) || metaKey || ctrlKey || altKey) return;
		if (target instanceof Element && target.closest(writes)) return;
		if (takes(true, event)) hear({ key: keys[key as keyof typeof keys] });
	});
	return () => listening.abort();
}
