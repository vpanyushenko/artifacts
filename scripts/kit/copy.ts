// The UI kit in packages/kit is a copy of Tailglow's, until that's published. It's never edited by
// hand: update.ts writes all of it, and check.ts fails the lint check when it isn't as it was written.
import { createHash } from 'node:crypto';
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

/** The kit's own license, and its notice of the names and of others' work. They go where the kit does. */
const terms = ['LICENSE', 'NOTICE'];

/** Where the kit is in Tailglow's repo, and here. */
export const kitFolder = 'packages/kit';

/** What's Tailglow's own: it needs Tailglow's servers, Stripe or Google Maps. */
const left = ['patterns/address', 'patterns/stripe', 'utils/chart-data/tailglow.js'];
/** The one function that uses it, with the file it's in. */
const leftFunction = { file: 'utils/chart-data/source.svelte.js', name: 'createTailglowMetrics' };

type Fields = Record<string, string>;
type KitPackage = {
	name: string;
	version: string;
	license: string;
	exports: Record<string, string | Fields>;
	sideEffects: string[];
	dependencies: Fields;
	peerDependencies: Fields;
};
type Lock = { packages: Record<string, [string, ...unknown[]]> };

/** Every file of a folder, by its path in it, in an order that's always the same. */
const filesIn = (folder: string) =>
	readdirSync(folder, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
		.filter((path) => !/(^|\/)(node_modules\/|\.DS_Store$)/.test(path))
		.sort();

/** One hash of all of a copy but SOURCE, which holds it. */
export function digestOf(folder: string): string {
	const hash = createHash('sha256');
	for (const path of filesIn(folder)) {
		if (path !== 'SOURCE') hash.update(`${path}\0`).update(readFileSync(join(folder, path)));
	}
	return hash.digest('hex');
}

/** Which commit of the kit a copy is, and the hash it had when it was written. */
export function readSource(folder: string) {
	const path = join(folder, 'SOURCE');
	const text = existsSync(path) ? readFileSync(path, 'utf8') : '';
	const [, commit, digest] = /^commit ([0-9a-f]{40})\nsha256 ([0-9a-f]{64})\n$/.exec(text) ?? [];
	return commit && digest ? { commit, digest } : undefined;
}

/** Runs git in `folder` and gives what it says. */
export function git(folder: string, ...words: string[]): string {
	const { exitCode, stdout, stderr } = Bun.spawnSync(['git', ...words], { cwd: folder });
	if (exitCode) throw new Error(`git ${words[0]} failed: ${stderr.toString().trim()}`);
	return stdout.toString();
}

/** What each `import` and `export … from` of a module names, and `@import` and the like in a stylesheet. */
const importsIn = (text: string) =>
	[
		...text.matchAll(/\b(?:from|import)\s*\(?\s*["']([^"'\n]+)["']/g),
		...text.matchAll(/@(?:import|plugin|reference)\s+["']([^"'\n]+)["']/g),
	].map(([, name]) => name as string);

/** The file of the kit an import names, or nothing when it names a package. */
function fileOf(lib: string, from: string, name: string) {
	const [path] = name.split('?') as [string];
	if (path.startsWith('#lib/')) return join(lib, path.slice('#lib/'.length));
	if (path.startsWith('.')) return resolve(lib, dirname(from), path);
}

/** `text` without the exported function `name` and the comment over it. */
function withoutFunction(text: string, name: string) {
	const [before, rest, ...more] = text.split(`\nexport function ${name}(`);
	const end = rest?.indexOf('\n}\n') ?? -1;
	if (!before || !rest || more.length || end < 0) throw new Error(`The kit has no one ${name}.`);
	const comment = before.endsWith('*/') ? before.lastIndexOf('\n/**') : before.length;
	return `${before.slice(0, comment).trimEnd()}\n${rest.slice(end + '\n}\n'.length)}`;
}

/** Writes a file that isn't as Tailglow has it any more, which it says itself, as the kit's license asks. */
function writeChanged(path: string, text: string) {
	const says = "Changed from Tailglow's: scripts/kit/copy.ts took out what only Tailglow can use.";
	writeFileSync(path, `${path.endsWith('.svelte') ? `<!-- ${says} -->` : `// ${says}`}\n${text}`);
}

/** Takes out what's Tailglow's own, and each line that imports it. */
function leaveOut(lib: string) {
	for (const path of left) {
		if (!existsSync(join(lib, path))) throw new Error(`The kit has no ${path} any more.`);
		rmSync(join(lib, path), { recursive: true });
	}

	const isLeft = (path: string | undefined) =>
		left.some((one) => path === join(lib, one) || path?.startsWith(`${join(lib, one)}/`));
	for (const path of filesIn(lib).filter((one) => /\.(js|ts|svelte)$/.test(one))) {
		const was = readFileSync(join(lib, path), 'utf8');
		const text = path === leftFunction.file ? withoutFunction(was, leftFunction.name) : was;
		const kept = text
			.split('\n')
			.filter(
				(line) =>
					!/^\s*(import|export)\b/.test(line) ||
					!importsIn(line).some((name) => isLeft(fileOf(lib, path, name))),
			);
		const now = kept.join('\n');
		if (now !== was) writeChanged(join(lib, path), now);
	}
}

/** Checks that every file the copy imports is in it, and gives the packages it imports. */
function packagesOf(lib: string): Set<string> {
	const packages = new Set<string>();
	for (const path of filesIn(lib).filter((one) => /\.(js|ts|svelte|css)$/.test(one))) {
		for (const name of importsIn(readFileSync(join(lib, path), 'utf8'))) {
			const file = fileOf(lib, path, name);
			if (!file) packages.add(/^(@[^/]+\/)?[^/]+/.exec(name)?.[0] ?? name);
			else if (
				![file, `${file}.js`, file.replace(/\.js$/, '.d.ts')].some((one) => existsSync(one))
			) {
				throw new Error(`${path} imports ${name}, which isn't in the copy.`);
			}
		}
	}
	return packages;
}

const inSource = (path: string) => path.replace('./.build/', './src/lib/');

/** The copy's package.json: read from its source, not a build, on the very versions Tailglow has. */
function packageOf(kit: KitPackage, lock: Lock, used: Set<string>) {
	const { svelte, ...dependencies } = kit.dependencies;
	const pinned = Object.keys(dependencies)
		.filter((name) => used.has(name))
		.sort()
		.map((name) => {
			const [id = ''] = lock.packages[`${kit.name}/${name}`] ?? lock.packages[name] ?? [];
			const version = id.slice(name.length + 1);
			if (!/^\d+\.\d+\.\d+/.test(version)) throw new Error(`Tailglow's lockfile has no ${name}.`);
			return [name, version];
		});
	return {
		name: kit.name,
		version: kit.version,
		license: kit.license,
		private: true,
		description:
			"Tailglow's UI kit but for what only Tailglow can use, copied by `bun run kit:update`.",
		type: 'module',
		imports: { '#lib': './src/lib/index.js', '#lib/*': './src/lib/*' },
		exports: Object.fromEntries(
			Object.entries(kit.exports).map(([name, to]) => [
				name,
				inSource(typeof to === 'string' ? to : (to.svelte ?? to.default ?? '')),
			]),
		),
		sideEffects: kit.sideEffects.map(inSource),
		dependencies: Object.fromEntries(pinned),
		peerDependencies: { ...kit.peerDependencies, svelte },
	};
}

/** Writes the kit as `commit` of the Tailglow checkout at `from` has it over the copy at `to`. */
export function copyKit(from: string, commit: string, to: string) {
	const scratch = mkdtempSync(join(tmpdir(), 'kit-'));
	try {
		const archive = join(scratch, 'kit.tar');
		git(from, 'archive', '--output', archive, `${commit}:${kitFolder}`, 'src/lib', ...terms);
		const copy = join(scratch, 'copy');
		mkdirSync(copy);
		const { success } = Bun.spawnSync(['tar', '-xf', archive, '-C', copy]);
		if (!success) throw new Error("The kit's files couldn't be unpacked.");

		const lib = join(copy, 'src/lib');
		leaveOut(lib);
		const kit = JSON.parse(git(from, 'show', `${commit}:${kitFolder}/package.json`));
		const lock = Bun.JSONC.parse(git(from, 'show', `${commit}:bun.lock`)) as Lock;
		const manifest = packageOf(kit, lock, packagesOf(lib));
		writeFileSync(join(copy, 'package.json'), `${JSON.stringify(manifest, null, '\t')}\n`);
		writeFileSync(join(copy, 'SOURCE'), `commit ${commit}\nsha256 ${digestOf(copy)}\n`);

		// Installed packages stay.
		mkdirSync(to, { recursive: true });
		for (const name of readdirSync(to)) {
			if (name !== 'node_modules') rmSync(join(to, name), { recursive: true });
		}
		cpSync(copy, to, { recursive: true });
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}
