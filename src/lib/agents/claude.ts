import { type Agent, type AgentEvent, inBase64 } from './agent.ts';
import { askTool, environment, findTool, type Line, runTool, type Tool } from './tool.ts';
import type { Doing, Problem } from './types.ts';

// `--restricted` leaves out every tool that runs a command, and keeps the file tools to the folder
// it's started in. Changes there are accepted; anything that would ask the person first is refused,
// as nobody is asked. Their own settings, hooks and MCP servers, which could do more, stay out.
const limits = [
	'--restricted',
	'--strict-mcp-config',
	'--disable-slash-commands',
	...['--tools', 'Read,Edit,Write,Glob,Grep'],
	...['--permission-mode', 'acceptEdits'],
	...['--permission-prompts', 'none'],
];

const without = [
	// With a key of another project's around, it would work on that key's bill, not as the person
	// signed in.
	'ANTHROPIC_API_KEY',
	'ANTHROPIC_AUTH_TOKEN',
	// The app can be started from inside a Claude Code session of its own.
	'CLAUDECODE',
	'CLAUDE_CODE_CHILD_SESSION',
	'CLAUDE_CODE_ENTRYPOINT',
	'CLAUDE_CODE_SESSION_ID',
];
const envFor = (path: string) => environment(path, (name) => !without.includes(name));

const missing: Problem = {
	says: "Claude Code isn't installed on this Mac.",
	command: 'curl -fsSL https://claude.ai/install.sh | bash',
};
const signedOut: Problem = {
	says: "Claude Code isn't signed in.",
	command: 'claude auth login',
	lasts: 'signed out',
};
const silent: Problem = { says: "Claude Code didn't answer.", command: 'claude update' };
const old: Problem = { says: 'Claude Code is too old to work here.', command: 'claude update' };

const does: Record<string, Doing> = { Write: 'writing', Edit: 'writing' };

/** Claude Code keeps a conversation for a month, unless told otherwise. */
const isLost = (says: unknown) => /No conversation found/i.test(String(says));

/** What the last line of a turn says went wrong. `resets` is when a limit it met is over, in seconds. */
function problemIn(result: Line, error: unknown, resets: unknown): Problem {
	if (error === 'authentication_failed' || error === 'oauth_org_not_allowed') return signedOut;
	const says = result.result || result.errors?.[0];
	return {
		says: typeof says === 'string' ? says : 'Claude Code ended before it finished.',
		...((error === 'rate_limit' || error === 'billing_error') && { lasts: 'limit' }),
		...(error === 'rate_limit' && typeof resets === 'number' && { until: resets * 1000 }),
	};
}

export const claude: Agent = {
	id: 'claude',
	runsCommands: false,
	host: 'api.anthropic.com',

	async problem() {
		const path = findTool('claude');
		if (!path) return missing;
		// Only whether it's signed in is read of this. As whom isn't the app's to know.
		const { ok, answer } = await askTool(path, ['auth', 'status', '--json'], envFor(path));
		if (ok) return;
		// Signed out, it says so. Too old, too slow or crashed, it says nothing of the kind.
		return answer?.loggedIn === false ? signedOut : silent;
	},

	start({ folder, guide, session, tell }) {
		let tool: Tool | undefined;
		let stopping = false;

		function send(text: string, pictures: Uint8Array[] = []) {
			const path = findTool('claude');
			if (!path) return tell({ type: 'end', how: 'failed', problem: missing });
			stopping = false;
			let over = false;
			let message = '';
			let error: unknown;
			let resets: unknown;
			const end = (event: AgentEvent & { type: 'end' }) => {
				if (over) return;
				over = true;
				tell(stopping ? { type: 'end', how: 'stopped' } : event);
			};

			function readStream(event: Line) {
				if (event?.type === 'message_start') message = String(event.message?.id);
				if (event?.type === 'content_block_start') {
					const { type, name } = event.content_block ?? {};
					if (type === 'thinking') tell({ type: 'does', what: 'thinking' });
					if (type === 'tool_use') tell({ type: 'does', what: does[name] ?? 'reading' });
				}
				const more = event?.type === 'content_block_delta' && event.delta?.text;
				if (typeof more === 'string') {
					tell({ type: 'says', piece: `${message}-${event.index}`, text: more });
				}
			}

			const args = ['-p', '--input-format', 'stream-json'];
			args.push('--output-format', 'stream-json', '--verbose');
			args.push('--include-partial-messages', ...limits, '--append-system-prompt', guide);
			if (session) args.push('--resume', session);
			tool = runTool({
				path,
				args,
				cwd: folder,
				env: envFor(path),
				onLine(line) {
					if (over) return;
					if (line.type === 'system' && line.subtype === 'init') {
						session = String(line.session_id);
						tell({ type: 'session', id: session });
					}
					if (line.type === 'system' && line.subtype === 'api_retry') {
						tell({ type: 'does', what: 'retrying' });
					}
					if (line.type === 'stream_event') readStream(line.event);
					if (line.type === 'assistant') error = line.error;
					if (line.type === 'rate_limit_event') {
						const { status, resetsAt } = line.rate_limit_info ?? {};
						resets = status === 'rejected' ? resetsAt : undefined;
					}
					if (line.type !== 'result') return;
					if (!line.is_error) return end({ type: 'end', how: 'done' });
					if (isLost(line.errors)) return end({ type: 'end', how: 'lost' });
					end({ type: 'end', how: 'failed', problem: problemIn(line, error, resets) });
				},
				onEnd(wrong) {
					tool = undefined;
					if (isLost(wrong)) return end({ type: 'end', how: 'lost' });
					const problem = /unknown option/i.test(wrong)
						? old
						: { says: wrong.split('\n').at(-1) || 'Claude Code ended before it finished.' };
					end({ type: 'end', how: 'failed', problem });
				},
			});
			// Through its input: what it's asked would show in the Mac's list of processes otherwise.
			const images = pictures.map((picture) => ({
				type: 'image',
				source: { type: 'base64', media_type: 'image/png', data: inBase64(picture) },
			}));
			const content = [{ type: 'text', text }, ...images];
			tool.end(`${JSON.stringify({ type: 'user', message: { role: 'user', content } })}\n`);
		}

		return {
			send,
			stop() {
				stopping = true;
				tool?.stop('SIGINT');
			},
		};
	},
};
