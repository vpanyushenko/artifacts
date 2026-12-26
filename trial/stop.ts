// Stop, just as the version of what an agent was about to begin is removed: held, or given back.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fill, kept, out, type Running } from './app.ts';

const code = resolve(process.env.CODE ?? '.');
process.env.PATH = `${resolve('trial/bin')}:${process.env.PATH}`;
const { openPrototypes } = await import(join(code, 'src/lib/core/prototypes.ts'));
const { openChats } = await import(join(code, 'src/lib/agents/chats.ts'));
let wrong = 0;
for (const ask of ['', 'Make it wider']) {
	const data = join(out, `data-stop-${ask.length}-${code.length}`); mkdirSync(data, { recursive: true }); fill(data, 'three');
	const prototypes = await openPrototypes(join(data, 'prototypes'), 'samples');
	let stopped: unknown; let removed: unknown;
	// It's removed, and Stop pressed, between the turn being taken up and its version being looked for.
	const chats = openChats({ ...prototypes, work: async (...what: unknown[]) => {
		if (stopped === undefined) { removed = await prototypes.remove('order', 'B', true); stopped = await chats.stop('order'); }
		return prototypes.work(...what);
	} });
	if (ask) await chats.add('order', ask, 'claude', { version: 'B' }); else await chats.send('order', ['comment-one', 'comment-two'], 'claude', { version: 'B' });
	await new Promise((done) => setTimeout(done, 1500));
	const app = { data } as Running;
	const last = kept(app, 'chat.json').turns.slice(3).map(({ ask, state }: { ask: string; state: string }) => `${state}: ${ask || 'comments alone'}`);
	const sent = kept(app, 'comments.json').filter((one: { sent?: object }) => one.sent).length;
	const isRight = removed === undefined && stopped === true && sent === 0 && last.join() === (ask ? `held: ${ask}` : '');
	console.log(`${isRight ? 'ok   ' : 'WRONG'} ${ask || 'comments alone'}: removed ${removed ?? 'yes'}, stopped ${stopped}, turns [${last}], ${sent} comments still sent`);
	if (!isRight) wrong += 1;
	chats.close(); prototypes.close();
}
process.exit(wrong ? 1 : 0);
