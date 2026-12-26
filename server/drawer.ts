// Comments' pictures are taken by the desktop app, which has a browser, when it started this server.
import type { Draw } from '../src/lib/core/drawing.ts';

/** What the server asks the app, and the app's answer: a PNG in base64, or why there's none. */
export type DrawAsk = { draw: number; page: Parameters<Draw>[0] };
export type DrawAnswer = { draw: number; png?: string; error?: string };

/** Nothing when no app started this server. */
export function drawer(): Draw | undefined {
	const send = process.send?.bind(process);
	if (!send) return;
	const waiting = new Map<number, (answer: DrawAnswer) => void>();
	process.on('message', (answer: DrawAnswer) => {
		waiting.get(answer.draw)?.(answer);
		waiting.delete(answer.draw);
	});
	let asked = 0;
	return (page) =>
		new Promise((done, failed) => {
			asked += 1;
			waiting.set(asked, ({ png, error }) => {
				if (png) done(Buffer.from(png, 'base64'));
				else failed(new Error(error ?? 'The app drew nothing.'));
			});
			send({ draw: asked, page } satisfies DrawAsk);
		});
}
