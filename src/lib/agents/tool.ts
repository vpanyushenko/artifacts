// Runs a command line tool that prints a line of JSON for each thing that happens.
import { type ChildProcess, spawn } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { createInterface } from 'node:readline';

/** Where the tools' own installers put them, for when the app wasn't started from a terminal. */
const usual = () => [
	join(homedir(), '.local/bin'),
	join(homedir(), '.bun/bin'),
	'/opt/homebrew/bin',
	'/usr/local/bin',
];

/** The tool's path, or nothing when it isn't installed. */
export function findTool(name: string): string | undefined {
	const folders = [...(process.env.PATH ?? '').split(delimiter), ...usual()];
	return folders
		.filter((folder) => folder.startsWith('/'))
		.map((folder) => join(folder, name))
		.find((path) => {
			try {
				accessSync(path, constants.X_OK);
				return true;
			} catch {
				return false;
			}
		});
}

/** A line of a tool's, as it says it: read it as data, whatever its shape. */
// biome-ignore lint/suspicious/noExplicitAny: each tool's lines are its own, and checked where they're read
export type Line = any;

export type Tool = {
	/** Sends it a line, or ends its input. */
	write: (line: string) => void;
	end: (last?: string) => void;
	/** Ends it: asked first, then made to. */
	stop: (signal?: 'SIGINT' | 'SIGTERM') => void;
};

const running = new Set<ChildProcess>();
// No agent works on after the server that would show its work is gone.
process.on('exit', () => {
	for (const child of running) child.kill('SIGKILL');
});

/** This process's environment, less the names in `without`. */
function environment(path: string, without: string[] = []): NodeJS.ProcessEnv {
	const env = { ...process.env };
	for (const name of without) delete env[name];
	// A tool installed through npm is a script that looks for the Node beside it.
	env.PATH = [dirname(path), env.PATH].filter(Boolean).join(delimiter);
	return env;
}

function read(text: string): Line {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

type Run = {
	path: string;
	args: string[];
	cwd?: string;
	/** Names to leave out of its environment. */
	without?: string[];
	onLine: (line: Line) => void;
	/** Once, when it's gone: the last of what it said was wrong. */
	onEnd: (wrong: string) => void;
};

export function runTool({ path, args, cwd, without, onLine, onEnd }: Run): Tool {
	const env = environment(path, without);
	const child = spawn(path, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
	running.add(child);
	let wrong = '';
	let over = false;
	const ended = () => {
		if (over) return;
		over = true;
		running.delete(child);
		onEnd(wrong.trim());
	};
	child.once('error', (error) => {
		wrong += error.message;
		ended();
	});
	child.once('close', ended);
	// It can be gone before it has read what it's sent. Its end says so.
	child.stdin.on('error', () => {});
	child.stderr.setEncoding('utf8').on('data', (text: string) => {
		wrong = (wrong + text).slice(-4000);
	});
	createInterface({ input: child.stdout }).on('line', (text) => {
		const line = read(text);
		if (line && typeof line === 'object') onLine(line);
	});
	return {
		write: (line) => child.stdin.write(`${line}\n`),
		end: (last) => child.stdin.end(last),
		stop(signal = 'SIGTERM') {
			child.kill(signal);
			setTimeout(() => child.kill('SIGKILL'), 3000).unref();
		},
	};
}

/** Runs a tool that gives one answer and ends. `ok` is whether it ended well. */
export const askTool = (path: string, args: string[], without?: string[]) =>
	new Promise<{ ok: boolean; answer?: Line }>((resolve) => {
		const child = spawn(path, args, {
			env: environment(path, without),
			stdio: ['ignore', 'pipe', 'ignore'],
			timeout: 15_000,
		});
		running.add(child);
		let printed = '';
		child.stdout.setEncoding('utf8').on('data', (text: string) => {
			printed += text;
		});
		const ended = (ok: boolean) => {
			running.delete(child);
			resolve({ ok, answer: read(printed) });
		};
		child.once('error', () => ended(false));
		child.once('close', (code) => ended(code === 0));
	});
