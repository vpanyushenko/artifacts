// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
// Temporary: the app's own server, as the app starts it, and what a page of it would ask.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export async function serve(data, env = {}, cwd = '.') {
	const child = spawn('bun', ['server/start.ts'], {
		cwd,
		env: { ...process.env, PORT: '0', ARTIFACTS_DATA: data, NODE_ENV: 'production', ...env },
		stdio: ['ignore', 'pipe', 'inherit'],
	});
	const link = await new Promise((found) => {
		createInterface({ input: child.stdout }).on('line', (line) => {
			const [, url] = line.match(/running at (\S+)/) ?? [];
			if (url) found(url);
		});
	});
	const { origin } = new URL(link);
	const cookie = (await fetch(link)).headers.get('set-cookie').split(';')[0];
	const headers = { cookie, origin, 'content-type': 'application/json' };
	return {
		link,
		get: async (path) => (await fetch(origin + path, { headers })).json(),
		async post(path, said) {
			const body = JSON.stringify(said);
			const answer = await fetch(origin + path, { method: 'POST', headers, body });
			return { status: answer.status, says: await answer.json() };
		},
		/** A conversation as it goes: `turns` is as it stands, `pieces` how often each turn's words grew. */
		async follow(id) {
			const chat = { turns: [], pieces: {} };
			const { body } = await fetch(`${origin}/chat/of/${id}`, { headers });
			(async () => {
				let text = '';
				for await (const part of body.pipeThrough(new TextDecoderStream())) {
					text += part;
					const whole = text.split('\n\n');
					text = whole.pop();
					for (const one of whole) {
						const { turns, turn } = JSON.parse(one.slice(6));
						if (turns) chat.turns = turns;
						const at = turn && chat.turns.findIndex(({ id }) => id === turn.id);
						if (!turn || at < 0) continue;
						if (turn.said.join('').length > chat.turns[at].said.join('').length) {
							chat.pieces[at] = (chat.pieces[at] ?? 0) + 1;
						}
						chat.turns[at] = turn;
					}
				}
			})().catch(() => {});
			return chat;
		},
		async stop() {
			child.kill('SIGTERM');
			if (child.exitCode === null) await new Promise((done) => child.once('close', done));
		},
	};
}

export async function until(what, test, seconds = 60) {
	for (let i = 0; i < seconds * 10; i++) {
		if (await test()) return true;
		await wait(100);
	}
	console.log(`  (gave up after ${seconds} s waiting for: ${what})`);
	return false;
}
