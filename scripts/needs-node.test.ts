import { afterAll, expect, test } from 'bun:test';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const folder = mkdtempSync(join(tmpdir(), 'needs-node-'));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

/** Runs the check on a machine whose only `node` is the one `put` puts there. */
const check = (name: string, put: (node: string) => void = () => {}) => {
	const bin = join(folder, name);
	mkdirSync(bin);
	put(join(bin, 'node'));
	const { exitCode, stderr } = Bun.spawnSync(
		[process.execPath, join(import.meta.dir, 'needs-node.ts')],
		{ env: { PATH: bin } },
	);
	return { exitCode, says: stderr.toString() };
};
const nodeOf = (version: string) => (node: string) => {
	writeFileSync(node, `#!/bin/sh\necho '{"node":"${version}"}'\n`);
	chmodSync(node, 0o755);
};

test('lets a recent enough Node through', () => {
	expect(check('recent', nodeOf('22.17.0'))).toEqual({ exitCode: 0, says: '' });
});

test('says which Node it needs when there is none', () => {
	const { exitCode, says } = check('none');
	expect(exitCode).toBe(1);
	expect(says).toContain('needs Node 22.17 or later');
	expect(says).toContain('Found no Node');
});

test('does not take Bun standing in for Node', () => {
	const { exitCode, says } = check('bun', (node) => symlinkSync(process.execPath, node));
	expect(exitCode).toBe(1);
	expect(says).toContain('Found no Node');
});

test('names the Node that is too old', () => {
	const { exitCode, says } = check('old', nodeOf('20.11.0'));
	expect(exitCode).toBe(1);
	expect(says).toContain('Found Node 20.11.0');
});
