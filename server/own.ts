// Builds the app as it is now and serves it on a free port, for a check to open. Run by
// playwright.config.ts, which reads the address from what this prints.
import { Database } from 'bun:sqlite';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { serveBuild } from './serve.ts';

const root = resolve(import.meta.dir, '..');
const kit = resolve(root, '.svelte-kit');
const dir = resolve(kit, `own-${process.pid}`);

process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
process.on('SIGTERM', () => process.exit());
process.on('SIGINT', () => process.exit());

// SvelteKit builds through one shared folder, so checks run at once take turns to build. The lock is
// SQLite's: it goes when this process does, however it ends.
mkdirSync(kit, { recursive: true });
const lock = new Database(resolve(kit, 'build.lock'));
lock.run('PRAGMA busy_timeout = 120000');
lock.run('BEGIN EXCLUSIVE');
const built = Bun.spawnSync(
	[resolve(root, 'node_modules/.bin/vite'), 'build', '--logLevel', 'warn'],
	{
		cwd: root,
		env: { ...process.env, NODE_ENV: 'production', BUILD_DIR: dir },
		stdout: 'inherit',
		stderr: 'inherit',
	},
);
lock.close();
if (!built.success) process.exit(1);

const { url } = await serveBuild(dir);
console.log(`artifacts is running at ${url}`);

// Playwright holds this process's input open. Killed outright it can't stop this, but the input ends.
process.stdin.on('end', () => process.exit()).resume();
