import { type ChildProcess, spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import type { Answer, Ask } from '../server/browser.ts';
import { drawPage } from './draw.ts';
import { lookAt } from './look.ts';

const root = resolve(import.meta.dirname, '..');

/**
 * Runs one of the server's scripts on Bun, does what it asks of a browser, and gives where it is once
 * it prints that. Its other lines are printed here.
 */
export function runServer(script: string, args: string[], env: NodeJS.ProcessEnv) {
	const child: ChildProcess = spawn('bun', [script, ...args], {
		cwd: root,
		env: { ...process.env, ...env, PORT: '0' },
		stdio: ['pipe', 'pipe', 'inherit', 'ipc'],
		serialization: 'json',
	});
	const ended = new Promise<number>((done) => child.once('close', (code) => done(code ?? 1)));
	const link = new Promise<string>((found, failed) => {
		child.once('error', (error: NodeJS.ErrnoException) =>
			failed(
				error.code === 'ENOENT'
					? new Error('artifacts runs on Bun, and found none. Get it from https://bun.sh.')
					: error,
			),
		);
		child.once('close', () => failed(new Error('Its server ended before it was ready.')));
		if (!child.stdout) return;
		createInterface({ input: child.stdout }).on('line', (line) => {
			const url = line.match(/running at (\S+)/)?.[1];
			if (url) found(url);
			else console.log(line);
		});
	});
	const looks = new Map<number, AbortController>();
	child.on('message', async (message) => {
		const asked = message as Ask;
		if ('end' in asked) return looks.get(asked.ask)?.abort();
		const answer: Answer = { ask: asked.ask };
		const look = new AbortController();
		looks.set(asked.ask, look);
		try {
			const { origin } = new URL(await link);
			answer.done = await ('draw' in asked
				? drawPage(origin, asked.draw)
				: lookAt(origin, asked.look, look.signal));
		} catch (error) {
			answer.error = (error as Error).message;
		}
		looks.delete(asked.ask);
		if (child.connected) child.send(answer);
	});
	return { link, ended, stop: () => child.kill() };
}

export type Server = {
	/** The link to its page. It fails when the server ends before it runs. */
	link: Promise<string>;
	/** Settles once the server is gone, whoever ended it. */
	ended: Promise<unknown>;
	stop: () => void;
};

/** Starts the app's server, on a free port. */
export const startServer = (data: string): Server =>
	runServer('server/start.ts', ['--until-input-ends'], {
		ARTIFACTS_DATA: data,
		NODE_ENV: 'production',
	});
