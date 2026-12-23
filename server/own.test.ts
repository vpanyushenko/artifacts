import { Database } from 'bun:sqlite';
import { afterEach, expect, test, vi } from 'bun:test';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const kit = resolve(import.meta.dir, '../.svelte-kit');
// The app is built first, as long as that takes.
const aBuild = 180_000;

const spawn = () =>
	Bun.spawn([process.execPath, join(import.meta.dir, 'own.ts')], {
		stdin: 'pipe',
		stdout: 'pipe',
		stderr: 'inherit',
	});
const started: ReturnType<typeof spawn>[] = [];
const start = () => {
	const own = spawn();
	started.push(own);
	return own;
};
afterEach(async () => {
	for (const own of started.splice(0)) {
		own.kill();
		await own.exited;
	}
});

// Each ends the input, which is what a killed check leaves: nobody at the other end.

test(
	'a check’s own app ends with it, however the check ends',
	async () => {
		const own = start();
		let says = '';
		for await (const part of own.stdout) {
			says += new TextDecoder().decode(part);
			if (says.includes('running at')) break;
		}
		const url = says.match(/running at (\S+)/)?.[1] ?? '';
		expect(await (await fetch(url)).text()).toContain('No prototypes yet');
		const folder = resolve(kit, `own-${own.pid}`);
		expect(existsSync(folder)).toBe(true);

		own.stdin.end();
		expect(await own.exited).toBe(0);
		expect(existsSync(folder)).toBe(false);
	},
	aBuild,
);

test(
	'a check that ends while its app is being built ends the build too',
	async () => {
		const own = start();
		const build = await vi.waitUntil(
			() => Number(Bun.spawnSync(['pgrep', '-P', String(own.pid)]).stdout.toString()),
			{ timeout: aBuild },
		);

		own.stdin.end();
		await own.exited;
		// It was stopped, not waited for: the app never got as far as running.
		expect(await new Response(own.stdout).text()).not.toContain('running at');
		expect(() => process.kill(build, 0)).toThrow();
	},
	aBuild,
);

test(
	'a check that ends while it waits its turn to build does not wait on',
	async () => {
		mkdirSync(kit, { recursive: true });
		using lock = new Database(join(kit, 'build.lock'));
		lock.run(`PRAGMA busy_timeout = ${aBuild}`);
		lock.run('BEGIN EXCLUSIVE');

		const own = start();
		own.stdin.end();
		expect(await own.exited).toBe(0);
	},
	aBuild,
);
