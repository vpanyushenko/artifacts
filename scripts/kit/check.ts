// Part of `bun run lint`: the UI kit's copy has to be as update.ts wrote it.
import { resolve } from 'node:path';
import { digestOf, kitFolder, readSource } from './copy.ts';

const kit = resolve(import.meta.dir, '../..', kitFolder);
if (readSource(kit)?.digest !== digestOf(kit)) {
	console.error(`${kitFolder} was changed by hand. It's a copy of Tailglow's UI kit, so change it
there and run \`bun run kit:update\`, or put what this app needs in src/lib/kit.
To undo the change: git checkout -- ${kitFolder} && git clean -fd ${kitFolder}`);
	process.exit(1);
}
