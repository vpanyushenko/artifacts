// Builds the app as it is now and serves it on a free port, for a check to open. Run by
// playwright.config.ts, which reads the address from what this prints.
import { Database, SQLiteError } from 'bun:sqlite';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { serveBuild } from './serve.ts';

const root = resolve(import.meta.dir, '..');
const kit = resolve(root, '.svelte-kit');
const dir = resolve(kit, `own-${process.pid}`);
let build: Bun.Subprocess | undefined;

/** Ends the build first, so it isn't still writing once its folder and its turn are given up. */
const stop = async () => {
	build?.kill();
	await build?.exited;
	process.exit();
};
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
// Playwright holds this process's input open. Killed outright it can't stop this, but the input ends.
process.stdin.on('end', stop).resume();

// SvelteKit builds through one shared folder, so checks run at once take turns to build. The lock is
// SQLite's: it goes when this process does, however it ends. SQLite's own wait would hold up a stop.
mkdirSync(kit, { recursive: true });
const lock = new Database(resolve(kit, 'build.lock'));
const takeTurn = () => {
	try {
		lock.run('BEGIN EXCLUSIVE');
		return true;
	} catch (error) {
		if (error instanceof SQLiteError && error.code === 'SQLITE_BUSY') return false;
		throw error;
	}
};
while (!takeTurn()) await Bun.sleep(100);
build = Bun.spawn([resolve(root, 'node_modules/.bin/vite'), 'build', '--logLevel', 'warn'], {
	cwd: root,
	env: { ...process.env, NODE_ENV: 'production', BUILD_DIR: dir },
	stdout: 'inherit',
	stderr: 'inherit',
});
const failed = await build.exited;
lock.close();
if (failed) process.exit(1);

const { url } = await serveBuild(dir, resolve(dir, 'data'));
console.log(`artifacts is running at ${url}`);
