// @ts-nocheck
// Temporary: presses a prototype in fresh tabs as early as it can, on a busy Mac, and says how each
// press that opened no box stood to the page's first paint, and whether the next one opened it.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { openApp } from './app.mjs';
import { openBrowser } from './driver.mjs';

const name = process.argv[2];
const data = mkdtempSync(join(tmpdir(), 'press-'));
const app = await openApp(data);
const b = await openBrowser(name);
console.log(`In ${b.version}, ${cpus().length} cores`);
const link = await app.link();
await b.go(link);
await b.see('p.live');
const { origin } = new URL(link);
const [first] = await b.tabs();
const field = 'textarea[aria-label="Your comment"]';

/** Where to press, once there's a glass, and from then on what the page hears. All in one call. */
const ready = `() => {
	const glass = document.querySelector('.glass');
	if (!glass || !document.querySelector('p.live')) return null;
	const r = glass.getBoundingClientRect();
	if (!window.got) {
		window.got = [];
		window.shown = Math.round(performance.now());
		requestAnimationFrame(() => requestAnimationFrame(() => { window.drawn = Math.round(performance.now()); }));
		addEventListener('pointerdown', (e) => window.got.push(Math.round(e.timeStamp)), true);
		new MutationObserver(() => {
			const open = Boolean(document.querySelector('textarea'));
			if (open !== window.open_) { window.open_ = open; window.got.push((open ? 'box ' : 'no box ') + Math.round(performance.now())); }
		}).observe(document.body, { childList: true, subtree: true });
	}
	return [r.x, r.y, r.width, r.height];
}`;
const press = async () => {
	let at;
	await b.until('a glass', async () => {
		at = await b.js(ready);
		return at;
	});
	await b.press(at[0] + at[2] * 0.2, at[1] + at[3] * 0.3);
};
const opens = (ms) =>
	b
		.see(field, undefined, ms)
		.then(() => true)
		.catch(() => false);
const says = () =>
	b.js(
		`() => JSON.stringify({ got: window.got, glassSeen: window.shown, twoFrames: window.drawn, painted: performance.getEntriesByType('paint').map((e) => e.name + ' ' + Math.round(e.startTime)), glass: (() => { const r = document.querySelector('.glass').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); })() })`,
	);

const busy = Array.from({ length: cpus().length + 1 }, () =>
	spawn(process.execPath, ['-e', 'for (;;);'], { stdio: 'ignore' }),
);
const rest = () => {
	for (const one of busy) one.kill('SIGKILL');
};
process.on('exit', rest);
let missed = 0;
const tabs = 20;
for (let turn = 1; turn <= tabs; turn++) {
	await b.tab();
	await b.go(`${origin}/open/order`);
	await press();
	if (!(await opens(1500))) {
		missed += 1;
		const early = await says();
		await press();
		console.log(`tab ${turn}: no box. Pressed again: ${await opens(3000)}. ${early}`);
	} else if (turn < 4) console.log(`tab ${turn}: a box. ${await says()}`);
	await b.ask('DELETE', '/window');
	await b.to(first);
}
console.log(`fresh tabs: ${tabs}, pressed with no box: ${missed}`);
rest();
await b.quit();
await app.quit();
process.exit(missed ? 1 : 0);
