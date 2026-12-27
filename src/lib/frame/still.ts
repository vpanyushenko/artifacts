import type { Scrolls } from './messages.ts';

/**
 * Settles `window.drawn` once the page is ready for its picture: loaded, at rest, and scrolled as `scrolls`
 * has it. Like frame.ts, whose script it asks for that, it's sent there as its own text and uses only what
 * it's given.
 */
export function standStill(scrolls: Scrolls) {
	const loaded = new Promise((done) => addEventListener('load', done, { once: true }));
	const greeted = new Promise<MessagePort>((done) => {
		const hear = ({ data, source, ports: [port] }: MessageEvent) => {
			if (data !== 'artifacts' || source !== window || !port) return;
			removeEventListener('message', hear);
			done(port);
		};
		addEventListener('message', hear);
	});
	const frames = () =>
		new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
	const drawn = async () => {
		await loaded;
		await document.fonts.ready;
		// What the page puts together once it has loaded.
		await new Promise((done) => setTimeout(done, 50));
		for (const animation of document.getAnimations()) {
			try {
				animation.finish();
			} catch {
				// One that never ends is drawn wherever it is.
			}
		}
		if (scrolls.length) {
			const port = await greeted;
			await new Promise((done) => {
				port.onmessage = ({ data }) => data.id === 1 && done(undefined);
				port.postMessage({ id: 1, ask: 'go', about: scrolls });
			});
		}
		await frames();
		return true;
	};
	Object.assign(window, { drawn: drawn() });
}
