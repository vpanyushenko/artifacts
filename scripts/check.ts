// `bun run check`: what's wrong in this repo's own code. The UI kit's copy is read for its types, and
// what svelte-check finds in it is left out: it's checked where it's made.
type Found = {
	type: 'ERROR' | 'WARNING';
	filename: string;
	start: { line: number; character: number };
	message: string;
};

const checking = Bun.spawn(
	['svelte-check', '--tsconfig', './tsconfig.json', '--output', 'machine-verbose'],
	{ stdout: 'pipe', stderr: 'inherit' },
);
const lines = (await new Response(checking.stdout).text()).split('\n');
const found = lines
	.filter((line) => /^\d+ \{/.test(line))
	.map((line): Found => JSON.parse(line.slice(line.indexOf('{'))));
const ours = found.filter(({ filename }) => !filename.includes('packages/kit/'));

for (const { type, filename, start, message } of ours) {
	console.error(`${filename}:${start.line + 1}:${start.character + 1} ${type}: ${message}`);
}
// Ended by anything but what it found, it says so itself.
const finished = lines.some((line) => /^\d+ COMPLETED /.test(line));
if (!finished) console.error(`svelte-check didn't finish.\n${lines.join('\n')}`);
else console.log(`${ours.length || 'Nothing'} to put right.`);
process.exit(finished && !ours.length ? 0 : 1);
