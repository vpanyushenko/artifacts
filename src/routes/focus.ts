/** How soon after a window is back it has moved the focus itself, in milliseconds. */
const soon = 300;

/**
 * Keeps the focus where the person left it. A Mac's window that was hidden puts it on the first
 * control there is as it's shown again, whatever had it. With none left to put it back on, calls
 * `otherwise`. Gives back what ends it.
 */
export function keepFocus(otherwise: () => void) {
	const ending = new AbortController();
	const { signal } = ending;
	let had: Element | null = null;
	let back = Number.NEGATIVE_INFINITY;
	let touched = Number.NEGATIVE_INFINITY;
	const touch = () => {
		touched = performance.now();
	};
	window.addEventListener('pointerdown', touch, { signal, capture: true });
	window.addEventListener('keydown', touch, { signal, capture: true });
	window.addEventListener(
		'blur',
		() => {
			had = document.activeElement;
		},
		{ signal },
	);
	window.addEventListener(
		'focus',
		() => {
			back = performance.now();
		},
		{ signal },
	);
	document.addEventListener(
		'focusin',
		({ target }) => {
			const now = performance.now();
			if (now - back > soon || now - touched < soon || target === had) return;
			// The person can come out of a prototype's frame by the keyboard, which isn't heard here.
			if (had instanceof HTMLIFrameElement) return;
			back = Number.NEGATIVE_INFINITY;
			if (had instanceof HTMLElement && had !== document.body && had.isConnected) had.focus();
			else otherwise();
		},
		{ signal },
	);
	return () => ending.abort();
}
