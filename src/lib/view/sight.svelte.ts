import { createSubscriber } from 'svelte/reactivity';

/** A keyboard is at least this tall. What a browser's own bars take as they come and go is less. */
const aKeyboard = 100;

const follow = createSubscriber((update) => {
	const listening = new AbortController();
	for (const event of ['resize', 'scroll']) {
		visualViewport?.addEventListener(event, update, { signal: listening.signal });
	}
	return () => listening.abort();
});

/**
 * What of the window is in sight, in its own pixels: less than all of it while a phone's keyboard
 * is up, or while it's zoomed in on.
 */
export const sight = {
	get now() {
		follow();
		const { clientWidth, clientHeight } = document.documentElement;
		const {
			offsetLeft: left,
			offsetTop: top,
			width,
			height,
			scale,
		} = visualViewport ?? {
			offsetLeft: 0,
			offsetTop: 0,
			width: clientWidth,
			height: clientHeight,
			scale: 1,
		};
		return {
			left,
			top,
			right: left + width,
			bottom: top + height,
			/** As wide and tall as it would be, not zoomed in on. */
			width: width * scale,
			height: height * scale,
			scale,
			isZoomed: scale > 1.01,
			isTyping: height * scale < clientHeight - aKeyboard,
		};
	},
};
