// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { page, wait } from './page.mjs';

const here = new URL('.', import.meta.url).pathname;
const state = existsSync(`${here}state.json`) ? JSON.parse(readFileSync(`${here}state.json`)) : {};
const args = process.argv.slice(2);
appendFileSync(
	`${here}calls.log`,
	`claude ${JSON.stringify(args.map((a) => a.slice(0, 80)))} cwd=${process.cwd()} key=${'ANTHROPIC_API_KEY' in process.env} nested=${'CLAUDECODE' in process.env}\n`,
);
const print = (line) => process.stdout.write(`${JSON.stringify(line)}\n`);
if (args[0] === 'auth') {
	print({ authMethod: state.claude === 'out' ? 'none' : 'claude.ai', configDirectory: '/x' });
	process.exit(state.claude === 'out' ? 1 : 0);
}
const known = `${here}sessions.log`;
const at = args.indexOf('--resume');
const resume = at < 0 ? undefined : args[at + 1];
let asked = '';
for await (const part of process.stdin) asked += part;
appendFileSync(`${here}calls.log`, `  asked: ${JSON.stringify(asked)}\n`);
if (resume && !(existsSync(known) && readFileSync(known, 'utf8').includes(resume))) {
	process.stderr.write(`No conversation found with session ID: ${resume}\n`);
	process.exit(1);
}
const session_id = resume ?? randomUUID();
asked = asked.split('Now:').at(-1);
appendFileSync(known, `${session_id}\n`);
print({
	type: 'system',
	subtype: 'init',
	session_id,
	cwd: process.cwd(),
	tools: ['Read', 'Edit', 'Write'],
});
process.on('SIGINT', () => {
	print({
		type: 'result',
		subtype: 'error_during_execution',
		is_error: true,
		errors: ['Request was aborted.'],
		session_id,
	});
	process.exit(1);
});
let messages = 0;
const stream = (event) => print({ type: 'stream_event', event, session_id });
async function block(content_block, deltas, pace) {
	stream({ type: 'message_start', message: { id: `msg_${++messages}_${process.pid}` } });
	stream({ type: 'content_block_start', index: 0, content_block });
	for (const delta of deltas) {
		await wait(pace);
		stream({ type: 'content_block_delta', index: 0, delta });
	}
	stream({ type: 'content_block_stop', index: 0 });
}
const says = (text) =>
	block(
		{ type: 'text', text: '' },
		text.match(/\S+\s*/g).map((text) => ({ type: 'text_delta', text })),
		35,
	);
const uses = (name, ms) =>
	block({ type: 'tool_use', name }, [{ type: 'input_json_delta', partial_json: '{' }], ms);
const slow = state.pace ?? (/very slow/i.test(asked) ? 90 : /slow/i.test(asked) ? 12 : 1);
const done = (more = {}) => {
	print({ type: 'result', subtype: 'success', is_error: false, session_id, ...more });
	process.exit(more.is_error ? 1 : 0);
};
await block({ type: 'thinking' }, [], 0);
await wait(700);
if (/signed out/i.test(asked)) {
	print({ type: 'assistant', error: 'authentication_failed', message: { content: [] } });
	done({ is_error: true, result: 'Not logged in · Please run /login' });
}
if (state.limit) await wait(2500);
if (state.limit || /usage limit/i.test(asked)) {
	print({ type: 'assistant', error: 'rate_limit', message: { content: [] } });
	done({ is_error: true, result: "You've hit your session limit · resets 11pm" });
}
if (/offline/i.test(asked)) {
	for (let i = 0; i < 3; i++) {
		print({ type: 'system', subtype: 'api_retry', attempt: i });
		await wait(1500);
	}
	done({ is_error: true, result: 'Unable to connect to API (ENOTFOUND)' });
}
if (/just a question/i.test(asked)) {
	await says('It rounds each share up to the cent, so the table never comes up short.');
	done();
}
const first = !existsSync('index.html');
const step = first ? 0 : readFileSync('index.html', 'utf8').includes('3.4rem') ? 4 : 3;
if (first) {
	await says("I'll start with the bill, then add the tip and the people.");
	await uses('Write', 900 * slow);
	writeFileSync('index.html', page(1));
	await wait(1200 * slow);
	await uses('Edit', 900 * slow);
	writeFileSync('index.html', page(2));
	await says(
		'You can enter the bill, pick a tip and how many are paying, and it says what each one pays.',
	);
} else {
	await uses('Read', 700 * slow);
	await uses('Edit', 900 * slow);
	writeFileSync('index.html', page(3) + `<!-- ${Date.now()} -->`);
	await says('What each one pays is much bigger now, and the background has a soft green.');
}
done();
