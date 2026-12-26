// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
import { randomUUID } from 'node:crypto';
import { keep, last, mode, wait, work } from './does.mjs';

const print = (line) => process.stdout.write(`${JSON.stringify(line)}\n`);
const args = process.argv.slice(2);
if (args[0] === 'auth') {
	print({ loggedIn: mode().how !== 'out' });
	process.exit(mode().how === 'out' ? 1 : 0);
}
let input = '';
for await (const part of process.stdin) input += part;
const { content } = JSON.parse(input).message;
const at = args.indexOf('--resume');
const session_id = at < 0 ? randomUUID() : args[at + 1];
const text = content[0].text;
keep(
	'claude',
	text,
	content.slice(1).map((one) => one.source.data),
);
print({ type: 'system', subtype: 'init', session_id });
const done = (more = {}) => {
	print({ type: 'result', subtype: 'success', is_error: false, session_id, ...more });
	process.exit(more.is_error ? 1 : 0);
};
process.on('SIGINT', () => done({ is_error: true, errors: ['Request was aborted.'] }));
const stream = (event) => print({ type: 'stream_event', event, session_id });
stream({ type: 'message_start', message: { id: 'one' } });
stream({
	type: 'content_block_start',
	index: 0,
	content_block: { type: 'tool_use', name: 'Edit' },
});
if (mode().how === 'out') {
	print({ type: 'assistant', error: 'authentication_failed', message: { content: [] } });
	done({ is_error: true, result: 'Not logged in' });
}
await work(text);
stream({ type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } });
stream({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: last } });
await wait(50);
done();
