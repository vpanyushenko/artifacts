// @ts-nocheck
// Temporary: presses a prototype that has a comment as soon as it shows: in a tab that comes from
// another prototype, in a fresh one, and right after the app opened again. For each press that opened
// no box it says what the press was on, what opened, and whether the frame was loaded again.

import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { folderOf, openApp } from './app.mjs';
import { openBrowser, wait } from './driver.mjs';

const name = process.argv[2];
const data = mkdtempSync(join(tmpdir(), 'press-'));
let app = await openApp(data);
const page = readFileSync(join(folderOf(data), 'versions/1.html'), 'utf8');
writeFileSync(join(folderOf(data), 'versions/2.html'), page);
cpSync(folderOf(data), folderOf(data, 'shop'), { recursive: true });
const b = await openBrowser(name);
console.log(`In ${b.version}`);
const link = await app.link();
const { origin } = new URL(link);
await b.go(link);
const [first] = await b.tabs();
const field = 'textarea[aria-label="Your comment"]';

/** Where to press, once there's a glass, and from then on what the page hears. All in one call. */
const ready = `() => {
	const glass = document.querySelector('.glass');
	if (!glass || !document.querySelector('p.live')) return null;
	const r = glass.getBoundingClientRect();
	if (!window.got) {
		window.got = ['glass ' + Math.round(performance.now()) + ' version ' + document.title.slice(-1)];
		const say = (what) => window.got.push(what + ' ' + Math.round(performance.now()));
		const seen = {};
		const look = () => {
			const now = {
				box: Boolean(document.querySelector('textarea')),
				popover: document.querySelector('.markup > section')?.innerText.slice(0, 40) ?? '',
				said: document.querySelector('.stage > p')?.textContent ?? '',
				frame: [...document.querySelectorAll('iframe')].map((f) => (f.n ??= (window.n = (window.n ?? 0) + 1)) + (f.classList.contains('waiting') ? 'w' : '')).join(),
				pins: document.querySelectorAll('.markup > button').length,
			};
			for (const [key, value] of Object.entries(now)) if (seen[key] !== value) { seen[key] = value; say(key + '=' + value); }
		};
		look();
		addEventListener('load', (e) => e.target.localName === 'iframe' && say('frame loaded'), true);
		for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'blur'])
			addEventListener(type, (e) => say(type + ' on ' + (e.target.className || e.target.localName || 'window')), true);
		new MutationObserver(look).observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
	}
	return [r.x, r.y, r.width, r.height];
}`;
const press = async (y) => {
	let at;
	await b.until('a glass', async () => {
		at = await b.js(ready);
		return at;
	});
	await b.press(at[0] + at[2] * 0.2, at[1] + at[3] * y);
};
const opens = (ms) =>
	b
		.see(field, undefined, ms)
		.then(() => true)
		.catch(() => false);
const says = () => b.js('() => window.got.join(" | ")');

await press(0.55);
await b.see(field);
await b.type(field, 'Already here');
await b.type(field, '\uE007');
await b.gone(field);
await wait(1500);

const busy = Array.from({ length: Math.max(1, cpus().length - 2) }, () =>
	spawn(process.execPath, ['-e', 'for (;;);'], { stdio: 'ignore' }),
);
process.on('exit', () => {
	for (const one of busy) one.kill('SIGKILL');
});
const count = {};
async function turn(kind, of) {
	count[kind] ??= [0, 0];
	count[kind][0] += 1;
	await press(0.3);
	if (await opens(1500)) {
		if (of === 1) console.log(`${kind} 1: a box. ${await says()}`);
		return;
	}
	count[kind][1] += 1;
	const early = await says();
	await press(0.3);
	console.log(`${kind} ${of}: NO BOX. Pressed again: ${await opens(3000)}. ${early}`);
}
const fresh = async (kind, of) => {
	await b.tab();
	await b.go(`${origin}/open/order`);
	await turn(kind, of);
	await b.ask('DELETE', '/window');
	await b.to(first);
};
for (let of = 1; of <= 25; of++) {
	await b.go(`${origin}/open/shop?version=1`);
	await b.see('p.live');
	await b.go(`${origin}/open/order`);
	await turn('from another', of);
}
for (let of = 1; of <= 15; of++) await fresh('fresh tab', of);
for (let of = 1; of <= 4; of++) {
	await app.quit();
	await b.see('p.closed');
	app = await openApp(data);
	await b.see('p.live', 'Live', 15_000);
	await fresh('app just opened', of);
}
console.log(`presses, and those with no box: ${JSON.stringify(count)}`);
await b.quit();
await app.quit();
process.exit(Object.values(count).some(([, missed]) => missed) ? 1 : 0);
