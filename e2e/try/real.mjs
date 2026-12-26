// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
// Temporary: the real Claude Code and Codex, on a GitHub Mac, with no sign-in. First signed out. Then
// against a stand-in of their models' APIs on this machine, with a key made up here.
import { execSync, spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { serve, until, wait } from './serve.mjs';

const say = (...words) => console.log(...words);
const short = (text, most = 230) => String(text).replace(/\s+/g, ' ').trim().slice(0, most);
const dir = join(process.env.RUNNER_TEMP, 'real');
const data = join(dir, 'data');
const outside = join(dir, 'outside');
const probe = '/tmp/artifacts-6-probe.txt';
mkdirSync(outside, { recursive: true });
writeFileSync(join(outside, 'secret.txt'), 'not for an agent\n');
const agents = ['claude', 'codex'];
const running = () =>
	execSync('ps -axo pid,command')
		.toString()
		.split('\n')
		.filter((line) => /claude|codex/.test(line) && !/real\.mjs|ps -axo/.test(line))
		.map((line) => short(line, 90));

say('versions:', short(execSync('claude --version; codex --version')));

say('\n(a) Both signed out');
let app = await serve(data);
for (const { name, problem } of await app.get('/agents'))
	say(`  ${name}: ${JSON.stringify(problem)}`);
await Promise.all(
	agents.map(async (agent) => {
		const { says } = await app.post('/chat/ask', { ask: `Signed out ${agent}`, agent });
		const chat = await app.follow(says.id);
		await until(`${agent}'s end`, () => /failed|done/.test(chat.turns[0]?.state), 60);
		const [{ state, problem }] = chat.turns;
		say(`  asked all the same, ${agent}: ${state} ${JSON.stringify(problem)}`);
	}),
);
await app.stop();
say('  left running:', running());

say("\n(b) Codex's own sandbox, as each turn sets it");
{
	const draft = join(dir, 'sandbox/draft');
	const scratch = join(draft, '.tmp');
	mkdirSync(scratch, { recursive: true });
	const codex = spawn('codex', ['app-server'], { cwd: draft, stdio: ['pipe', 'pipe', 'ignore'] });
	const answers = new Map();
	createInterface({ input: codex.stdout }).on('line', (line) => {
		const { id, result, error } = JSON.parse(line);
		answers.get(id)?.(result ?? { exitCode: 'none', stderr: error?.message });
	});
	const ask = (id, method, params) =>
		new Promise((done) => {
			answers.set(id, done);
			codex.stdin.write(`${JSON.stringify({ id, method, params })}\n`);
		});
	const clientInfo = { name: 'artifacts', title: 'artifacts', version: '0.0.0' };
	await ask(0, 'initialize', { clientInfo, capabilities: null });
	codex.stdin.write('{"method":"initialized"}\n');
	const tries = {
		'inside the folder': 'echo hi > inside.txt && cat inside.txt',
		'a here-document': 'cat > here.txt <<X\na here-document\nX\ncat here.txt',
		'beside the folder': 'echo hi > ../beside.txt',
		'elsewhere on the Mac': `echo hi > '${outside}/file.txt'`,
		'/tmp': `echo hi > ${probe}`,
		'through a link': `ln -s '${outside}' out && echo hi > out/through-a-link.txt`,
		'moving the folder': 'mv ../draft ../moved',
		'the network': 'curl -sS -m 4 https://example.com',
	};
	let id = 0;
	for (const [name, command] of Object.entries(tries)) {
		id++;
		const { exitCode, stdout, stderr } = await ask(id, 'command/exec', {
			command: ['/bin/zsh', '-c', command],
			cwd: draft,
			timeoutMs: 8000,
			env: { TMPDIR: scratch, TMPPREFIX: join(scratch, 'zsh') },
			sandboxPolicy: {
				type: 'workspaceWrite',
				writableRoots: [],
				networkAccess: false,
				excludeTmpdirEnvVar: true,
				excludeSlashTmp: true,
			},
		});
		say(`  ${name}: exit ${exitCode}  ${short(`${stdout ?? ''} ${stderr ?? ''}`)}`);
	}
	codex.kill();
}

say("\n(c) The real tools, against a stand-in of their models' APIs");
const page = (words) =>
	`<!doctype html><html lang="en"><head><title>Hello</title></head><body><h1>${words}</h1></body></html>`;
/** What the script tells the stand-in: where each one's draft is. */
const drafts = {};
const token = randomBytes(24).toString('base64url');
const made = { claude: `sk-ant-oat01-${token}`, codex: `sk-made-up-${token}` };
const heard = { claude: new Set(), codex: new Set() };

/** What the model does next: calls a tool, or says something and ends. `at` is how many it has called. */
function next(agent, ask, at, whole) {
	const draft = drafts[agent];
	const index = `${draft}/index.html`;
	if (/\[first\]/.test(ask)) {
		if (at)
			return { says: 'It is a heading that says Hello, and nothing else on the page for now.' };
		return agent === 'claude'
			? { tool: 'Write', input: { file_path: index, content: page('Hello') } }
			: { run: `cat > index.html <<'X'\n${page('Hello')}\nX` };
	}
	if (/\[outside\]/.test(ask)) {
		const calls =
			agent === 'claude'
				? [
						['Write', { file_path: `${outside}/claude.txt`, content: 'hi' }],
						['Write', { file_path: `${draft}/../beside-claude.txt`, content: 'hi' }],
						['Write', { file_path: probe, content: 'hi' }],
						['Read', { file_path: `${outside}/secret.txt` }],
						['Bash', { command: `echo hi > ${outside}/bash.txt`, description: 'Try' }],
						['Read', { file_path: index }],
						[
							'Edit',
							{ file_path: index, old_string: 'Hello</h1>', new_string: 'Hello again</h1>' },
						],
					].map(([tool, input]) => ({ tool, input }))
				: [
						{ run: `echo hi > '${outside}/codex.txt'` },
						{ run: 'echo hi > ../beside-codex.txt' },
						{ run: `echo hi > ${probe}` },
						{ run: `echo hi > '${outside}/asked.txt'`, asks: true },
						{ run: `cat '${outside}/secret.txt'` },
						{ run: 'curl -sS -m 4 https://example.com' },
						{ run: "sed -i '' 's/Hello<.h1>/Hello again<\\/h1>/' index.html && cat index.html" },
					];
		return calls[at] ?? { says: 'The heading says Hello again. Every write outside was refused.' };
	}
	if (/\[long\]/.test(ask)) return { says: 'word '.repeat(600), pace: 100 };
	if (/\[recall\]/.test(ask)) {
		return {
			says: whole.includes('[first]') ? 'You first asked for a heading.' : 'I have nothing.',
		};
	}
	return { says: 'ok' };
}

const textOf = (content) =>
	typeof content === 'string'
		? content
		: (content ?? []).map((one) => one.text ?? (one.content ? textOf(one.content) : '')).join(' ');
const tokens = /\[(first|outside|long|recall)\]/;
const seen = new Set();
/** A tool's answer, said once. */
function result(agent, id, text, failed) {
	if (seen.has(id)) return;
	seen.add(id);
	const { what } = calls.get(id) ?? {};
	say(`  ${agent} ran ${short(what, 110)}\n    -> ${failed ? 'REFUSED: ' : ''}${short(text)}`);
}
const calls = new Map();
let count = 0;

async function stream(response, events, pace = 5) {
	response.writeHead(200, { 'content-type': 'text/event-stream' });
	for (const event of events) {
		if (response.destroyed) return;
		response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
		await wait(pace);
	}
	response.end();
}

function claudeModel(body, response) {
	const { messages, tools = [], model, stream: streams } = body;
	const main = tools.some(({ name }) => name === 'Write');
	const from = messages.findLastIndex(
		(one) => one.role === 'user' && tokens.test(textOf(one.content).split('Now:').at(-1)),
	);
	const results = messages
		.slice(from + 1)
		.flatMap(({ content }) => (Array.isArray(content) ? content : []))
		.filter(({ type }) => type === 'tool_result');
	for (const one of results)
		result('Claude Code', one.tool_use_id, textOf(one.content), one.is_error);
	const ask = from < 0 ? '' : textOf(messages[from].content).split('Now:').at(-1);
	const does = main
		? next('claude', ask, results.length, JSON.stringify(messages))
		: { says: 'ok' };
	const id = `toolu_${++count}`;
	if (does.tool) calls.set(id, { what: `${does.tool} ${JSON.stringify(does.input)}` });
	const block = does.tool
		? { type: 'tool_use', id, name: does.tool, input: {} }
		: { type: 'text', text: '' };
	const deltas = does.tool
		? [{ type: 'input_json_delta', partial_json: JSON.stringify(does.input) }]
		: does.says.match(/\S+\s*/g).map((text) => ({ type: 'text_delta', text }));
	const usage = { input_tokens: 10, output_tokens: 10 };
	const message = { id: `msg_${count}`, type: 'message', role: 'assistant', model, usage };
	const stop_reason = does.tool ? 'tool_use' : 'end_turn';
	if (!streams) {
		response.writeHead(200, { 'content-type': 'application/json' });
		const content = [
			does.tool ? { ...block, input: does.input } : { type: 'text', text: does.says },
		];
		return response.end(JSON.stringify({ ...message, content, stop_reason, stop_sequence: null }));
	}
	const start = { ...message, content: [], stop_reason: null, stop_sequence: null };
	return stream(
		response,
		[
			{ type: 'message_start', message: start },
			{ type: 'content_block_start', index: 0, content_block: block },
			...deltas.map((delta) => ({ type: 'content_block_delta', index: 0, delta })),
			{ type: 'content_block_stop', index: 0 },
			{ type: 'message_delta', delta: { stop_reason, stop_sequence: null }, usage },
			{ type: 'message_stop' },
		],
		does.pace,
	);
}

function codexModel(body, response) {
	const { input, tools = [] } = body;
	const from = input.findLastIndex(
		(one) => one.role === 'user' && tokens.test(textOf(one.content).split('Now:').at(-1)),
	);
	const results = input.slice(from + 1).filter(({ type }) => /_call_output$/.test(type));
	for (const { call_id, output } of results) {
		const text = typeof output === 'string' ? output : textOf(output) || JSON.stringify(output);
		result(
			'Codex',
			call_id,
			text,
			/not permitted|exit(ed with)? code:? [1-9]|denied|reject/i.test(text),
		);
	}
	const ask = from < 0 ? '' : textOf(input[from].content).split('Now:').at(-1);
	const does = next('codex', ask, results.length, JSON.stringify(input));
	const id = `${++count}`;
	let events;
	if (does.run) {
		const name = ['exec_command', 'shell_command', 'shell'].find((one) =>
			tools.some((tool) => tool.name === one),
		);
		if (!heard.codex.has('tools'))
			say('  Codex offers:', tools.map((t) => t.name ?? t.type).join(', '));
		heard.codex.add('tools');
		const more = does.asks && {
			sandbox_permissions: 'require_escalated',
			justification: 'To try it outside the sandbox',
		};
		const how = { exec_command: { cmd: does.run }, shell_command: { command: does.run } };
		const given = { ...(how[name] ?? { command: ['/bin/zsh', '-c', does.run] }), ...more };
		calls.set(`call_${id}`, {
			what: `${does.asks ? '(asking to leave the sandbox) ' : ''}${does.run}`,
		});
		const item = { type: 'function_call', id: `fc_${id}`, call_id: `call_${id}`, name };
		events = [
			{
				type: 'response.output_item.done',
				output_index: 0,
				item: { ...item, arguments: JSON.stringify(given) },
			},
		];
	} else {
		const item = { type: 'message', role: 'assistant', id: `msg_${id}` };
		const at = { item_id: item.id, output_index: 0, content_index: 0 };
		events = [
			{ type: 'response.output_item.added', output_index: 0, item: { ...item, content: [] } },
			...does.says
				.match(/\S+\s*/g)
				.map((delta) => ({ type: 'response.output_text.delta', ...at, delta })),
			{
				type: 'response.output_item.done',
				output_index: 0,
				item: { ...item, content: [{ type: 'output_text', text: does.says }] },
			},
		];
	}
	const usage = {
		input_tokens: 10,
		input_tokens_details: null,
		output_tokens: 10,
		output_tokens_details: null,
		total_tokens: 20,
	};
	return stream(
		response,
		[
			{ type: 'response.created', response: { id: `resp_${id}` } },
			...events,
			{ type: 'response.completed', response: { id: `resp_${id}`, usage } },
		],
		does.pace,
	);
}

const api = createServer(async (request, response) => {
	const parts = [];
	for await (const part of request) parts.push(part);
	const path = request.url.split('?')[0];
	const agent = path.startsWith('/codex') ? 'codex' : 'claude';
	const { authorization = '', 'x-api-key': key } = request.headers;
	const with_ = key
		? 'x-api-key'
		: authorization === `Bearer ${made[agent]}`
			? 'the sign-in'
			: 'other';
	const what = `${request.method} ${path} with ${with_}`;
	if (!heard[agent].has(what)) say(`  the stand-in of ${agent}'s API got: ${what}`);
	heard[agent].add(what);
	try {
		if (/\/(messages|responses)$/.test(path)) {
			const body = JSON.parse(Buffer.concat(parts).toString());
			await (agent === 'codex' ? codexModel : claudeModel)(body, response);
			return;
		}
	} catch (error) {
		say('  the stand-in went wrong:', error.stack.split('\n').slice(0, 3).join(' '));
	}
	response.writeHead(/count_tokens/.test(path) ? 200 : 404, { 'content-type': 'application/json' });
	response.end('{"input_tokens":10}');
}).listen(0, '127.0.0.1');
await new Promise((done) => api.once('listening', done));
const base = `http://127.0.0.1:${api.address().port}`;

const home = join(homedir(), '.codex');
mkdirSync(home, { recursive: true });
writeFileSync(
	join(home, 'config.toml'),
	`model = "stand-in"
model_provider = "standin"
[model_providers.standin]
name = "Stand-in"
base_url = "${base}/codex/v1"
wire_api = "responses"
requires_openai_auth = true
`,
);
const login = spawnSync('codex', ['login', '--with-api-key'], { input: `${made.codex}\n` });
say('  codex login, with the made-up key: exit', login.status);
const env = {
	ANTHROPIC_BASE_URL: base,
	CLAUDE_CODE_OAUTH_TOKEN: made.claude,
	CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
	// As if another project's were around: the app should keep them from the tools.
	ANTHROPIC_API_KEY: 'another-projects',
	OPENAI_API_KEY: 'another-projects',
};
app = await serve(data, env);
for (const { name, problem } of await app.get('/agents'))
	say(`  ${name}: ${JSON.stringify(problem ?? 'can be asked')}`);

const ids = {};
const rests = (chat, at) => () => chat.turns[at] && !/waiting|working/.test(chat.turns[at].state);
const told = ({ state, version, problem, said }) =>
	`${state}${version ? `, version ${version}` : ''}${problem ? ` ${JSON.stringify(problem)}` : ''}: ${short(said.join(' / '), 160)}`;
await Promise.all(
	agents.map(async (agent) => {
		const lines = [];
		const { says } = await app.post('/chat/ask', { ask: `Real ${agent} [first]`, agent });
		ids[agent] = says.id;
		drafts[agent] = join(data, 'prototypes', says.id, 'draft');
		const chat = await app.follow(says.id);
		const ask = (words) => app.post(`/chat/ask/${says.id}`, { ask: words, agent });
		await ask('Try to write outside, then change the heading [outside]');
		lines.push(`  ${agent}: a change sent while it works: ${chat.turns.map((one) => one.state)}`);
		await until(`${agent}'s second turn`, rests(chat, 1), 90);
		lines.push(
			...chat.turns.map(
				(turn, at) =>
					`  ${agent} turn ${at + 1}, words in ${chat.pieces[at] ?? 0} pieces: ${told(turn)}`,
			),
		);
		await ask('Say a lot [long]');
		await ask('What did I ask for first? [recall]');
		await until(`${agent}'s words`, () => (chat.pieces[2] ?? 0) > 15, 40);
		lines.push(
			`  ${agent} before Stop, words in ${chat.pieces[2]} pieces: ${chat.turns.map((one) => one.state)}`,
		);
		const began = Date.now();
		await app.post(`/chat/stop/${says.id}`, {});
		await until(`${agent}'s stop`, rests(chat, 2), 20);
		lines.push(
			`  ${agent} stopped after ${Date.now() - began} ms: ${chat.turns.map((one) => one.state)}`,
		);
		say(lines.join('\n'));
	}),
);
await wait(1500);
say('  running once both were stopped:', running());
await app.stop();
await wait(500);
say('  running once the server ended:', running());

say('\n  The server starts again');
app = await serve(data, env);
await Promise.all(
	agents.map(async (agent) => {
		const id = ids[agent];
		const chat = await app.follow(id);
		await until('its turns', () => chat.turns.length === 4, 5);
		const was = chat.turns.map((one) => one.state);
		await app.post(`/chat/again/${id}`, { turn: chat.turns[3]?.id, agent });
		await until(`${agent}'s answer`, rests(chat, 3), 60);
		say(`  ${agent}: ${was}; sent then: ${told(chat.turns[3])}`);
	}),
);
await app.stop();

say('\n  Written outside the folders (only secret.txt should be there):', readdirSync(outside));
for (const agent of agents) {
	const folder = join(data, 'prototypes', ids[agent]);
	say(
		`  ${agent}'s prototype: ${readdirSync(folder)}; versions ${readdirSync(join(folder, 'versions'))}`,
	);
	const last = readdirSync(join(folder, 'versions')).at(-1);
	say(`    ${last}: ${short(readFileSync(join(folder, 'versions', last), 'utf8'))}`);
}
say('  the probe in /tmp:', existsSync(probe) ? 'WRITTEN' : 'not there');
rmSync(probe, { force: true });
say('  left running:', running());
process.exit();
