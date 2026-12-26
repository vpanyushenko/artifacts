// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { keep, last, work } from './does.mjs';

const print = (line) => process.stdout.write(`${JSON.stringify(line)}\n`);
async function turn(threadId, turnId, [{ text }, ...pictures]) {
	keep(
		'codex',
		text,
		pictures.map(({ url }) => url.split(',')[1]),
	);
	const tell = (method, params) => print({ method, params: { threadId, turnId, ...params } });
	tell('item/started', { item: { type: 'fileChange', id: 'a' } });
	await work(text);
	tell('item/completed', { item: { type: 'agentMessage', id: 'b', text: last } });
	tell('turn/completed', { turn: { id: turnId, status: 'completed', error: null } });
}
createInterface({ input: process.stdin })
	.on('line', (line) => {
		const { id, method, params } = JSON.parse(line);
		const answer = (result) => print({ id, result });
		if (method === 'initialize') answer({});
		if (method === 'account/read')
			answer({ account: { type: 'chatgpt' }, requiresOpenaiAuth: true });
		if (method === 'config/read') answer({ config: {} });
		if (method === 'thread/start') answer({ thread: { id: randomUUID() } });
		if (method === 'thread/resume') answer({});
		if (method === 'turn/interrupt') process.exit(0);
		if (method === 'turn/start') {
			const turnId = randomUUID();
			answer({ turn: { id: turnId } });
			turn(params.threadId, turnId, params.input);
		}
	})
	.on('close', () => process.exit());
