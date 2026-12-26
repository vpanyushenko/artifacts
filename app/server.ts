import { type ChildProcess, spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import type { DrawAnswer, DrawAsk } from '../server/drawer.ts';

const root = resolve(import.meta.dirname, '..');

export type Server = {
	/** The link to its page. It fails when the server ends before it runs. */
	link: Promise<string>;
	/** Settles once the server is gone, whoever ended it. */
	ended: Promise<void>;
	stop: () => void;
};

/** Starts the server on Bun, on a free port. `draw` takes the pictures it asks for, as base64 PNGs. */
export function startServer(
	data: string,
	draw: (origin: string, page: DrawAsk['page']) => Promise<string>,
): Server {
	const child: ChildProcess = spawn('bun', ['server/start.ts', '--until-input-ends'], {
		cwd: root,
		env: { ...process.env, PORT: '0', ARTIFACTS_DATA: data, NODE_ENV: 'production' },
		stdio: ['pipe', 'pipe', 'inherit', 'ipc'],
		serialization: 'json',
	});
	const ended = new Promise<void>((done) => child.once('close', () => done()));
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
		});
	});
	child.on('message', async (message) => {
		const { draw: asked, page } = message as DrawAsk;
		const answer: DrawAnswer = { draw: asked };
		try {
			answer.png = await draw(new URL(await link).origin, page);
		} catch (error) {
			answer.error = (error as Error).message;
		}
		if (child.connected) child.send(answer);
	});
	return { link, ended, stop: () => child.kill() };
}
