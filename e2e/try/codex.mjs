// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { page, wait } from './page.mjs';

const here = new URL('.', import.meta.url).pathname;
const state = existsSync(`${here}state.json`) ? JSON.parse(readFileSync(`${here}state.json`)) : {};
const log = (text) => appendFileSync(`${here}calls.log`, `${text}\n`);
log(
	`codex keys=${['OPENAI_API_KEY', 'CODEX_API_KEY', 'CODEX_ACCESS_TOKEN'].filter((n) => n in process.env)} cwd=${process.cwd()}`,
);
const print = (line) => process.stdout.write(`${JSON.stringify(line)}\n`);
const known = `${here}threads.log`;
let stopped = false;
async function turn(threadId, turnId, text) {
	text = text.split('Now:').at(-1);
	const tell = (method, params) => {
		if (!stopped || method === 'turn/completed')
			print({ method, params: { threadId, turnId, ...params } });
	};
	const end = (status, error = null) =>
		tell('turn/completed', { turn: { id: turnId, status, error, items: [] } });
	const says = async (words) => {
		const id = randomUUID();
		tell('item/started', { item: { type: 'agentMessage', id, text: '' } });
		for (const delta of words.match(/\S+\s*/g)) {
			await wait(35);
			tell('item/agentMessage/delta', { itemId: id, delta });
		}
		tell('item/completed', { item: { type: 'agentMessage', id, text: words } });
	};
	const does = async (item, ms) => {
		tell('item/started', { item: { id: randomUUID(), ...item } });
		await wait(ms);
	};
	await does({ type: 'reasoning' }, 800);
	if (/usage limit/i.test(text))
		return end('failed', {
			message: "You've hit your usage limit. Try again at 11:00 PM.",
			codexErrorInfo: 'usageLimitExceeded',
		});
	await does({ type: 'commandExecution', commandActions: [{ type: 'read' }] }, 600);
	for (let i = 0; i < (/very slow/i.test(text) ? 200 : /slow/i.test(text) ? 20 : 2); i++) {
		await does({ type: 'fileChange' }, 500);
		if (stopped) return end('interrupted');
	}
	writeFileSync('index.html', page(existsSync('index.html') ? 3 : 2) + `<!-- ${Date.now()} -->`);
	await says('What each one pays stands out more, and the page is a soft green.');
	end('completed');
}
createInterface({ input: process.stdin })
	.on('line', (text) => {
		const { id, method, params } = JSON.parse(text);
		log(`  ${method} ${JSON.stringify(params ?? {}).slice(0, 900)}`);
		const answer = (result) => print({ id, result });
		if (method === 'initialize') answer({ userAgent: 'x' });
		if (method === 'account/read')
			answer({
				account: state.codex === 'out' ? null : { type: 'chatgpt' },
				requiresOpenaiAuth: true,
			});
		if (method === 'config/read') answer({ config: { mcp_servers: { linear: { command: 'x' } } } });
		if (method === 'thread/start') {
			const thread = randomUUID();
			appendFileSync(known, `${thread}\n`);
			answer({ thread: { id: thread } });
		}
		if (method === 'thread/resume') {
			if (existsSync(known) && readFileSync(known, 'utf8').includes(params.threadId))
				answer({ thread: { id: params.threadId } });
			else print({ id, error: { code: -32600, message: 'no rollout found for thread id' } });
		}
		if (method === 'turn/start') {
			const turnId = randomUUID();
			answer({ turn: { id: turnId, status: 'inProgress' } });
			turn(params.threadId, turnId, params.input[0].text);
		}
		if (method === 'turn/interrupt') {
			stopped = true;
			answer({});
		}
	})
	.on('close', () => process.exit());
