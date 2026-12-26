// @ts-nocheck
// Temporary: presses a prototype in fresh tabs as early as it can, and says where a press got to.
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openApp } from './app.mjs';
import { openBrowser, wait } from './driver.mjs';

const name = process.argv[2];
mkdirSync('try-shots', { recursive: true });
const data = mkdtempSync(join(tmpdir(), 'press-'));
const app = await openApp(data);
const b = await openBrowser(name);
console.log(`In ${b.version}`);
const link = await app.link();
await b.go(link);
await b.see('p.live');
const { origin } = new URL(link);
const [first] = await b.tabs();
const field = 'textarea[aria-label="Your comment"]';

const listen = () =>
	b.js(`() => {
		window.got = [];
		window.t0 = performance.now();
		for (const type of ['pointerdown', 'pointerup', 'pointercancel'])
			addEventListener(type, (e) => window.got.push(type + ' on ' + (e.target.className || e.target.localName) + ' at ' + Math.round(e.clientX) + ',' + Math.round(e.clientY) + ' ' + Math.round(performance.now())), true);
	}`);
const says = () =>
	b.js(
		`() => JSON.stringify({ got: window.got, now: Math.round(performance.now()), painted: performance.getEntriesByType('paint').map((e) => e.name + ' ' + Math.round(e.startTime)), glass: (() => { const r = document.querySelector('.glass')?.getBoundingClientRect(); return r && [r.x, r.y, r.width, r.height].map(Math.round); })(), focus: document.hasFocus(), seen: document.visibilityState, frames: document.querySelectorAll('iframe').length })`,
	);
const pressAt = async (x, y) => {
	await b.see('.glass');
	const [left, top, width, height] = await b.js(
		'() => { const r = document.querySelector(".glass").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }',
	);
	await b.press(left + width * x, top + height * y);
};
const opens = (ms) =>
	b
		.see(field, undefined, ms)
		.then(() => true)
		.catch(() => false);

async function inTab(does) {
	await b.tab();
	await b.go(`${origin}/open/order`);
	await listen();
	await b.see('p.live');
	const out = await does();
	await b.ask('DELETE', '/window');
	await b.to(first);
	return out;
}

let lost = 0;
let race = 0;
for (let turn = 1; turn <= 15; turn++) {
	await inTab(async () => {
		await pressAt(0.2, 0.3);
		if (await opens(1500)) return;
		const state = await says();
		const reached = JSON.parse(state).got.some((one) => one.startsWith('pointerdown'));
		if (reached) race += 1;
		else lost += 1;
		await pressAt(0.2, 0.3);
		const again = await opens(1500);
		console.log(
			`tab ${turn}: no box. The page ${reached ? 'got' : 'never got'} the press. Pressed again: ${again}. ${state}`,
		);
	});
}
console.log(`fresh tabs: 15, presses the page never got: ${lost}, got but no box: ${race}`);
for (const y of [0.3, 0.55, 0.7]) {
	await inTab(async () => {
		await wait(1500);
		await pressAt(0.2, y);
		console.log(`settled, at ${y}: box ${await opens(1500)} ${await says()}`);
	});
}
await b.shot(`try-shots/${name}-press.png`);
await b.quit();
await app.quit();
process.exit(race ? 1 : 0);
