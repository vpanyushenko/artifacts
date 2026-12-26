// `bun run kit:update <Tailglow's checkout> [commit]`: takes the UI kit as that checkout's newest
// commit has it, or as the one named does.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { copyKit, git, kitFolder, readSource } from './copy.ts';

const root = resolve(import.meta.dir, '../..');
const to = join(root, kitFolder);
const [from, ref = 'HEAD'] = process.argv.slice(2);

function stop(why: string): never {
	console.error(why);
	process.exit(1);
}

if (!from) stop("Say where Tailglow's checkout is: bun run kit:update ../tailglow");
if (!existsSync(join(from, kitFolder))) stop(`There's no ${kitFolder} in ${resolve(from)}.`);

try {
	const was = readSource(to);
	const commit = git(from, 'rev-parse', '--verify', `${ref}^{commit}`).trim();
	copyKit(from, commit, to);
	const now = readSource(to);
	if (was?.digest === now?.digest) {
		console.log(`The kit is as ${commit.slice(0, 7)} has it already.`);
	} else {
		const { exitCode } = Bun.spawnSync(['bun', 'install'], { cwd: root, stdout: 'inherit' });
		if (exitCode) stop('The kit is copied, but its packages were not installed: run bun install.');
		console.log(`The kit is now ${commit.slice(0, 7)}. Look at the app before you commit it.`);
	}
} catch (error) {
	stop((error as Error).message);
}
