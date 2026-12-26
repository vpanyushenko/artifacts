import { type ChildProcess, spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';

const root = resolve(import.meta.dirname, '..');

export type Server = {
	/** The link to its page. It fails when the server ends before it runs. */
	link: Promise<string>;
	/** Settles once the server is gone, whoever ended it. */
	ended: Promise<void>;
	stop: () => void;
};

/** Starts the server on Bun, on a free port. */
export function startServer(data: string): Server {
	const child: ChildProcess = spawn('bun', ['server/start.ts', '--until-input-ends'], {
		cwd: root,
		env: { ...process.env, PORT: '0', ARTIFACTS_DATA: data, NODE_ENV: 'production' },
		stdio: ['pipe', 'pipe', 'inherit'],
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
	return { link, ended, stop: () => child.kill() };
}
