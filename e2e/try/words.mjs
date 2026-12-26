// @ts-nocheck
// Temporary: whether Safari's typing on into a half word is the page's doing, or its own.
import { mkdirSync, mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openApp } from './app.mjs';
import { openBrowser, wait } from './driver.mjs';

mkdirSync('try-shots', { recursive: true });
const web = createServer((_, response) => {
	response.setHeader('content-type', 'text/html');
	response.end(
		'<!doctype html><title>Bare</title><textarea></textarea><textarea id="kept">Half wri</textarea>',
	);
});
await new Promise((done) => web.listen(0, '127.0.0.1', done));
const app = await openApp(mkdtempSync(join(tmpdir(), 'words-')));
const b = await openBrowser(process.argv[2]);
const field = 'textarea[aria-label="Your comment"]';
const value = (css) => b.js('(css) => document.querySelector(css).value', css);
const end = (css) =>
	b.js(
		'(css) => { const f = document.querySelector(css); f.focus(); f.setSelectionRange(f.value.length, f.value.length); }',
		css,
	);
const bare = `http://127.0.0.1:${web.address().port}/`;

for (const [what, css, first] of [
	['typed there', 'textarea', 'Half wri'],
	['there from the start', '#kept', undefined],
]) {
	for (const pause of [0, 2500]) {
		await b.go(bare);
		if (first) await b.type(css, first);
		else await end(css);
		await wait(pause);
		await b.type(css, 'tten while');
		await wait(500);
		console.log(`a bare field, ${what}, after ${pause} ms: “${await value(css)}”`);
	}
}
await b.go(await app.link());
await b.see('p.live');
for (const reload of [false, true]) {
	for (const [half, rest, whole] of [
		['Half wri', 'tten while', 'Half written while'],
		['Half', ' written while', 'Half written while'],
	]) {
		await b.see('.glass');
		await wait(700);
		const [left, top, width, height] = await b.js(
			'() => { const r = document.querySelector(".glass").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }',
		);
		await b.press(left + width * 0.2, top + height * 0.55);
		await b.see(field);
		await b.type(field, half);
		await wait(1000);
		if (reload) {
			await b.reload();
			await b.see(field, half);
		}
		await wait(2500);
		await b.type(field, rest);
		await wait(500);
		const got = await value(field);
		console.log(
			`the page, “${half}”, ${reload ? 'loaded again' : 'left open'}: “${got}”${got === whole ? '' : '  <-- not what was typed'}`,
		);
		await b.click('[aria-label="Cancel (Esc)"]');
	}
}
await b.quit();
await app.quit();
process.exit();
