import { afterAll, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const own = Bun.spawn([process.execPath, join(import.meta.dir, 'own.ts')], {
	stdin: 'pipe',
	stdout: 'pipe',
	stderr: 'inherit',
});
afterAll(() => own.kill());

test('a check’s own app ends with it, however the check ends', async () => {
	let says = '';
	for await (const part of own.stdout) {
		says += new TextDecoder().decode(part);
		if (says.includes('running at')) break;
	}
	const url = says.match(/running at (\S+)/)?.[1] ?? '';
	expect(await (await fetch(url)).text()).toContain('No prototypes yet');
	const folder = resolve(import.meta.dir, `../.svelte-kit/own-${own.pid}`);
	expect(existsSync(folder)).toBe(true);

	// What a killed check leaves: nobody at the other end.
	own.stdin.end();
	expect(await own.exited).toBe(0);
	expect(existsSync(folder)).toBe(false);
	// The app is built first, as long as that takes.
}, 180_000);
