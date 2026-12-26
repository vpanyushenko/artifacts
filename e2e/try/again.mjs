// @ts-nocheck
// Temporary: closes the app under a half-written comment, and opens it again, a few times over.
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { folderOf, openApp } from './app.mjs';
import { openBrowser, wait } from './driver.mjs';

const name = process.argv[2];
mkdirSync('try-shots', { recursive: true });
const data = mkdtempSync(join(tmpdir(), 'again-'));
const field = 'textarea[aria-label="Your comment"]';
let app = await openApp(data);
const b = await openBrowser(name);
await b.go(await app.link());
await b.see('p.live');
await b.js(`() => {
	window.log = [];
	const t0 = performance.now();
	const say = (what) => window.log.push(Math.round(performance.now() - t0) + ' ' + what);
	window.say = say;
	document.addEventListener('visibilitychange', () => say(document.visibilityState));
	for (const type of ['pointerdown', 'keydown', 'blur', 'focus']) window.addEventListener(type, (e) => say(type + ' ' + (e.key ?? '') + ' ' + (e.target.localName ?? 'window')), true);
	new MutationObserver(() => { const f = document.querySelector('${field}'); const now = (document.querySelector('p.live,p.closed')?.className.split(' ')[0]) + ' ' + (f ? 'field' : 'no field') + ' ' + document.querySelectorAll('iframe').length; if (now !== window.was) { window.was = now; say(now); } }).observe(document.body, { childList: true, subtree: true, attributes: true });
}`);
let failed = 0;
for (let turn = 1; turn <= 6; turn++) {
	await b.see('.glass');
	const [left, top, width, height] = await b.js(
		'() => { const r = document.querySelector(".glass").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }',
	);
	await b.js(`() => window.say('turn ${turn}')`);
	await b.press(left + width * 0.2, top + height * 0.55);
	await b.see(field);
	await b.type(field, `Turn ${turn}`);
	await wait(500);
	await app.quit();
	await b.see('p.closed');
	await b.type(field, ' closed');
	await wait(300);
	app = await openApp(data);
	try {
		await b.see('p.live', 'Live', 15_000);
		await b.see(field, `Turn ${turn} closed`, 3000);
		await wait(800);
		await b.see(field, `Turn ${turn} closed`, 100);
		console.log(`ok  turn ${turn}`);
		await b.type(field, '\uE007');
		await b.gone(field);
	} catch (error) {
		failed += 1;
		console.log(`NO  turn ${turn}: ${error.message}`);
		console.log(
			await b.js(
				`() => JSON.stringify({ at: location.href, log: window.log, field: document.querySelector('${field}')?.value, note: document.querySelector('p.note')?.textContent, pins: [...document.querySelectorAll('.markup > button')].map((e) => e.getAttribute('aria-label')), local: Object.entries(localStorage), session: Object.entries(sessionStorage) })`,
			),
		);
		const file = join(folderOf(data), 'unsent.json');
		console.log(existsSync(file) ? readFileSync(file, 'utf8') : 'no unsent.json');
		if (await b.has(field)) await b.type(field, '\uE007');
		await wait(500);
		await b.js('() => { window.log = window.log ?? []; window.say = window.say ?? (() => {}); }');
	}
}
await b.quit();
await app.quit();
process.exit(failed ? 1 : 0);
