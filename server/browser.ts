// What takes a browser is done by the desktop app, when it started this server: comments' pictures,
// and the look the check has at a page.
import type { Draw } from '../src/lib/core/drawing.ts';
import type { Look, Seen } from '../src/lib/guide/check.ts';

type What = { draw: Parameters<Draw>[0] } | { look: Parameters<Look>[0] };

/** What the server asks the app. `end` calls off what it asked by that number. */
export type Ask = { ask: number } & (What | { end: true });
/** The app's answer: a PNG in base64, what it saw, or what went wrong. */
export type Answer = { ask: number; done?: string | Seen; error?: string };

export type Browser = { draw: Draw; look: Look };

/** Nothing when no app started this server. */
export function browser(): Browser | undefined {
	const send = process.send?.bind(process);
	if (!send) return;
	const waiting = new Map<number, (answer: Answer) => void>();
	process.on('message', (answer: Answer) => {
		waiting.get(answer.ask)?.(answer);
		waiting.delete(answer.ask);
	});
	let asked = 0;
	const ask = (what: What, signal?: AbortSignal) =>
		new Promise<string | Seen>((take, fail) => {
			asked += 1;
			const number = asked;
			const end = () => send({ ask: number, end: true } satisfies Ask);
			waiting.set(number, ({ done, error }) => {
				signal?.removeEventListener('abort', end);
				if (done) take(done);
				else fail(new Error(error ?? 'The app gave no answer.'));
			});
			send({ ask: number, ...what } satisfies Ask);
			signal?.addEventListener('abort', end);
		});
	return {
		draw: async (page) => Buffer.from((await ask({ draw: page })) as string, 'base64'),
		look: async (page, signal) => (await ask({ look: page }, signal)) as Seen,
	};
}
