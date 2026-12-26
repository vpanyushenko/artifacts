// Part of `bun run lint`: the UI kit's copy has to be as update.ts wrote it, and what this app shares
// with it on the same version, so neither is loaded twice.
import { resolve } from 'node:path';
import { digestOf, kitFolder, readSource } from './copy.ts';

const root = resolve(import.meta.dir, '../..');
const kit = resolve(root, kitFolder);
const wrong: string[] = [];

if (readSource(kit)?.digest !== digestOf(kit)) {
	wrong.push(`${kitFolder} was changed by hand. It's a copy of Tailglow's UI kit, so change it
there and run \`bun run kit:update\`, or put what this app needs in src/lib/kit.
To undo the change: git checkout -- ${kitFolder} && git clean -fd ${kitFolder}`);
}

const { devDependencies: ours } = await Bun.file(resolve(root, 'package.json')).json();
const { dependencies: theirs } = await Bun.file(resolve(kit, 'package.json')).json();
for (const [name, as] of [
	['@lucide/svelte', '@lucide/svelte'],
	['tailwindcss', 'tailwindcss'],
	['@tailwindcss/vite', 'tailwindcss'],
] as const) {
	if (ours[name] === theirs[as]) continue;
	wrong.push(
		`package.json has ${name} ${ours[name]}, and the UI kit is on ${theirs[as]}: use that.`,
	);
}

if (wrong.length) {
	console.error(wrong.join('\n\n'));
	process.exit(1);
}
