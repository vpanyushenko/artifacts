import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { type Agent, type AgentEvent, inBase64 } from './agent.ts';
import { findTool, type Line, runTool } from './tool.ts';
import type { Doing, Problem } from './types.ts';

// Codex runs commands, each in the sandbox macOS enforces. This one lets them write in the folder it
// works in alone, not in the shared temporary folders it has by default, and keeps them off the
// network. Nobody is asked to let one out: what's refused stays refused.
const sandbox = {
	type: 'workspaceWrite',
	writableRoots: [],
	networkAccess: false,
	excludeTmpdirEnvVar: true,
	excludeSlashTmp: true,
};

// These work outside that sandbox: the person's own, for their own work, so they stay out of this.
const outside = [
	'apps',
	'browser_use',
	'browser_use_external',
	'computer_use',
	'hooks',
	'image_generation',
	'in_app_browser',
	'plugins',
	'remote_plugin',
	'skill_mcp_dependency_install',
];

// With a key or a token of another project's around, it could work on that one's bill, not as the
// person signed in.
const without = ['OPENAI_API_KEY', 'CODEX_API_KEY', 'CODEX_ACCESS_TOKEN'];

const missing: Problem = {
	says: "Codex isn't installed on this Mac.",
	command: 'npm install -g @openai/codex',
};
const signedOut: Problem = {
	says: "Codex isn't signed in.",
	command: 'codex login',
	lasts: 'signed out',
};
const cut: Problem = { says: 'Codex ended before it finished.' };

/** Codex's app server, for as long as one turn, or one question, takes. */
function open(
	path: string,
	cwd: string | undefined,
	told: (line: Line) => void,
	gone: (says: string) => void,
) {
	let asked = 0;
	const answers = new Map<number, { take: (result: Line) => void; fail: (error: Error) => void }>();
	const tool = runTool({
		path,
		args: ['app-server'],
		cwd,
		without,
		onLine(line) {
			if (line.method && line.id !== undefined) {
				// It asks the person for something. Nobody is there to say yes.
				const error = { code: -32601, message: 'Nobody can be asked here.' };
				return tool.write(JSON.stringify({ id: line.id, error }));
			}
			if (line.method) return told(line);
			const answer = answers.get(line.id);
			answers.delete(line.id);
			if (line.error) answer?.fail(new Error(String(line.error.message)));
			else answer?.take(line.result);
		},
		onEnd(wrong) {
			const says = wrong.split('\n').at(-1) || cut.says;
			gone(says);
			for (const { fail } of answers.values()) fail(new Error(says));
		},
	});
	const ask = (method: string, params: object) =>
		new Promise<Line>((take, fail) => {
			const id = asked++;
			answers.set(id, { take, fail });
			tool.write(JSON.stringify({ id, method, params }));
		});
	return {
		ask,
		stop: tool.stop,
		async begin() {
			await ask('initialize', {
				clientInfo: { name: 'artifacts', title: 'artifacts', version: '0.0.0' },
				capabilities: null,
			});
			tool.write(JSON.stringify({ method: 'initialized' }));
		},
	};
}

type Server = ReturnType<typeof open>;

/** What a conversation is set to. It can write nothing until a turn opens the folder with `sandbox`. */
async function settingFor(server: Server, folder: string, guide: string) {
	const { config } = await server.ask('config/read', { cwd: folder });
	const servers = Object.keys(config?.mcp_servers ?? {});
	const scratch = join(folder, '.tmp');
	await mkdir(scratch, { recursive: true });
	return {
		cwd: folder,
		approvalPolicy: 'never',
		sandbox: 'read-only',
		developerInstructions: guide,
		config: {
			web_search: 'disabled',
			features: Object.fromEntries(outside.map((feature) => [feature, false])),
			mcp_servers: Object.fromEntries(servers.map((name) => [name, { enabled: false }])),
			// A shell needs a temporary folder it can write in, if only for a `<<EOF`.
			shell_environment_policy: { set: { TMPDIR: scratch, TMPPREFIX: join(scratch, 'zsh') } },
		},
	};
}

const looks = ['read', 'listFiles', 'search'];

function doingIn(item: Line): Doing | undefined {
	if (item?.type === 'reasoning') return 'thinking';
	if (item?.type === 'fileChange') return 'writing';
	if (item?.type !== 'commandExecution') return;
	const all = item.commandActions ?? [];
	return all.length && all.every((one: Line) => looks.includes(one.type)) ? 'reading' : 'working';
}

/** When the last of its limits that are used up is over, in milliseconds, if it said so. */
function resetOf(limits: Line): number | undefined {
	const used = [limits?.primary, limits?.secondary].filter((one) => one?.usedPercent >= 100);
	const resets = used.map((one) => Number(one.resetsAt) * 1000).filter((at) => at > 0);
	return resets.length ? Math.max(...resets) : undefined;
}

/** `limits` is what it last said of them. */
function problemIn(error: Line, limits: Line): Problem {
	// Signed out since it was asked, it can say so in its message alone.
	const refused = /\b401 Unauthorized\b/.test(error?.message);
	if (refused || error?.codexErrorInfo === 'unauthorized') return signedOut;
	if (typeof error?.message !== 'string') return cut;
	const isLimit = /LimitExceeded$/.test(String(error.codexErrorInfo));
	return { says: error.message, ...(isLimit && { lasts: 'limit', until: resetOf(limits) }) };
}

export const codex: Agent = {
	id: 'codex',
	host: 'chatgpt.com',

	async problem() {
		const path = findTool('codex');
		if (!path) return missing;
		const server = open(
			path,
			undefined,
			() => {},
			() => {},
		);
		const late = setTimeout(server.stop, 15_000);
		try {
			await server.begin();
			// Only whether there's an account is read of this. Whose isn't the app's to know.
			const { account, requiresOpenaiAuth } = await server.ask('account/read', {});
			return account || !requiresOpenaiAuth ? undefined : signedOut;
		} catch {
			return { says: "Codex didn't start.", command: 'codex update' };
		} finally {
			clearTimeout(late);
			server.stop();
		}
	},

	start({ folder, guide, session, tell }) {
		let server: Server | undefined;
		let stopping = false;
		let turn: string | undefined;

		async function send(text: string, pictures: Uint8Array[] = []) {
			const path = findTool('codex');
			if (!path) return tell({ type: 'end', how: 'failed', problem: missing });
			stopping = false;
			turn = undefined;
			const heard = new Set<string>();
			let limits: Line;
			let over = false;
			const end = (event: AgentEvent & { type: 'end' }) => {
				if (over) return;
				over = true;
				tell(stopping ? { type: 'end', how: 'stopped' } : event);
				server?.stop();
			};

			function told({ method, params }: Line) {
				if (over || (params?.threadId && params.threadId !== session)) return;
				if (method === 'item/started') {
					const what = doingIn(params.item);
					if (what) tell({ type: 'does', what });
				}
				if (method === 'item/agentMessage/delta') {
					heard.add(params.itemId);
					tell({ type: 'says', piece: params.itemId, text: String(params.delta) });
				}
				if (method === 'item/completed' && params.item?.type === 'agentMessage') {
					const { id, text: whole } = params.item;
					if (!heard.has(id)) tell({ type: 'says', piece: id, text: String(whole) });
				}
				if (method === 'error' && params.willRetry) tell({ type: 'does', what: 'retrying' });
				if (method === 'account/rateLimits/updated') limits = params.rateLimits;
				if (method !== 'turn/completed') return;
				const { status, error } = params.turn;
				if (status === 'completed') end({ type: 'end', how: 'done' });
				else if (status === 'interrupted') end({ type: 'end', how: 'stopped' });
				else end({ type: 'end', how: 'failed', problem: problemIn(error, limits) });
			}

			const mine = open(path, folder, told, (says) =>
				end({ type: 'end', how: 'failed', problem: { says } }),
			);
			server = mine;
			try {
				await mine.begin();
				const setting = await settingFor(mine, folder, guide);
				if (session) {
					try {
						await mine.ask('thread/resume', { ...setting, threadId: session });
					} catch {
						return end({ type: 'end', how: 'lost' });
					}
				} else {
					const { thread } = await mine.ask('thread/start', setting);
					session = String(thread.id);
					tell({ type: 'session', id: session });
				}
				if (stopping) return end({ type: 'end', how: 'stopped' });
				const begun = await mine.ask('turn/start', {
					threadId: session,
					input: [
						{ type: 'text', text, text_elements: [] },
						...pictures.map((picture) => ({
							type: 'image',
							url: `data:image/png;base64,${inBase64(picture)}`,
						})),
					],
					cwd: folder,
					approvalPolicy: 'never',
					sandboxPolicy: sandbox,
				});
				turn = String(begun.turn.id);
				if (stopping) stop();
			} catch (error) {
				end({ type: 'end', how: 'failed', problem: { says: (error as Error).message } });
			}
		}

		function stop() {
			stopping = true;
			const mine = server;
			if (!mine) return;
			// Asked to, it ends the turn itself and keeps what was said. If it doesn't, it's ended.
			if (turn) mine.ask('turn/interrupt', { threadId: session, turnId: turn }).catch(() => {});
			setTimeout(mine.stop, turn ? 3000 : 0).unref();
		}

		return { send, stop };
	},
};
