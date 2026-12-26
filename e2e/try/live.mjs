// @ts-nocheck
// Temporary: the app and a real browser beside each other, through what #9 asks.
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { folderOf, openApp } from './app.mjs';
import { openBrowser, wait } from './driver.mjs';

const name = process.argv[2];
const enter = '\uE007';
mkdirSync('try-shots', { recursive: true });
const data = mkdtempSync(join(tmpdir(), 'try-'));
const folder = folderOf(data);
const read = (file) =>
	existsSync(join(folder, file)) ? readFileSync(join(folder, file), 'utf8') : '';

let app = await openApp(data);
const b = await openBrowser(name);
console.log(`In ${b.version}`);
let failed = 0;
async function step(label, run) {
	const began = Date.now();
	try {
		console.log(`ok  ${label}: ${(await run()) ?? ''} (${Date.now() - began} ms in all)`);
	} catch (error) {
		failed += 1;
		const state = await b
			.js(
				'() => JSON.stringify({ field: document.querySelector("textarea[aria-label="Your comment"]")?.value, sign: document.querySelector("p.live,p.closed")?.textContent, note: document.querySelector("p.note")?.textContent, pins: [...document.querySelectorAll(".markup > button")].map((e) => e.getAttribute("aria-label")), local: Object.values(localStorage).join().slice(0, 200) })',
			)
			.catch((e) => e.message);
		console.log(`    ${state} ${read('unsent.json').slice(0, 200)}`);
		console.log(`NO  ${label}: ${String(error.message).slice(0, 400)}`);
		await b.shot(`try-shots/${name}-NO-${failed}.png`).catch(() => {});
		await app.page.screenshot({ path: `try-shots/${name}-app-NO-${failed}.png` }).catch(() => {});
	}
}
const pin = (words) => `button[aria-label$=": ${words}"]`;
const field = 'textarea[aria-label="Your comment"]';
const inApp = async (css, ms = 8000) => {
	const began = Date.now();
	await app.page.waitForSelector(css, { timeout: ms });
	return Date.now() - began;
};
/** Presses the prototype in the browser, `x` and `y` of the way over it. */
const pressAt = async (x, y) => {
	await b.see('.glass');
	const [left, top, width, height] = await b.js(
		'() => { const r = document.querySelector(".glass").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }',
	);
	await b.press(left + width * x, top + height * y);
	await b.see(field);
};

let origin = '';
await step('the button gives a link with a key, and the address loses it', async () => {
	const link = await app.link();
	origin = new URL(link).origin;
	if (!/^http:\/\/127\.0\.0\.1:\d+\/open\/order\?key=[\w-]{32}$/.test(link)) throw new Error(link);
	await b.go(link);
	await b.see('p.live');
	const at = await b.where();
	if (at !== `${origin}/open/order`) throw new Error(at);
	return `${at}, title “${await b.title()}”, history ${await b.js('() => history.length')}`;
});
await step('no chat, all tools and sizes', async () => {
	if (await b.has('[aria-label^="Chat"]')) throw new Error('It has the chat.');
	const [tools, sizes, width] = await b.js(
		'() => [document.querySelectorAll(".tools fieldset")[0].innerText, document.querySelectorAll(".tools fieldset")[1].querySelectorAll("input").length, document.querySelector(".stage").clientWidth === innerWidth]',
	);
	await b.shot(`try-shots/${name}-open.png`);
	return JSON.stringify([tools, sizes, width]);
});
await step('a comment in the browser shows in the app', async () => {
	await pressAt(0.2, 0.55);
	await b.type(field, 'Make it bigger');
	await b.type(field, enter);
	return `after ${await inApp(pin('Make it bigger'))} ms`;
});
await step('its picture is taken', async () => {
	await b.until('a picture', async () => read('comments.json').includes('"picture"'));
});
await step('an edit in the app shows in the browser', async () => {
	await app.page.click(pin('Make it bigger'));
	await app.page.click('.words[title="Edit"]');
	await app.page.fill(field, 'Make it smaller');
	await app.page.press(field, 'Enter');
	return `after ${await b.see(pin('Make it smaller'))} ms`;
});
await step('a delete in the app shows in the browser', async () => {
	await app.page.click(pin('Make it smaller'));
	await app.page.click('[aria-label="Edit or delete"]');
	await app.page.click('[role=menuitem].delete');
	return `after ${await b.gone(pin('Make it smaller'))} ms`;
});
await step('and Undo', async () => {
	await app.page.click('text=Undo');
	return `after ${await b.see(pin('Make it smaller'))} ms`;
});
await step('a delete in the browser shows in the app', async () => {
	await app.page.keyboard.press('Escape');
	await b.click(pin('Make it smaller'));
	await b.click('[aria-label="Edit or delete"]');
	await b.click('[role=menuitem].delete');
	const began = Date.now();
	await app.page.waitForFunction(
		() => !document.querySelector('button[aria-label^="Comment 1:"]'),
		undefined,
		{ timeout: 8000 },
	);
	return `after ${Date.now() - began} ms`;
});
await step('a new version shows in both', async () => {
	await b.reload();
	await b.see('p.live');
	const first = readFileSync(join(folder, 'versions/1.html'), 'utf8');
	writeFileSync(join(folder, 'versions/2.html'), first.replace('Pickup in 8', 'Pickup in 5'));
	const began = Date.now();
	await Promise.all([
		b.until('version 2', async () => (await b.title()).includes('version 2')),
		app.page.waitForFunction(() => document.title.includes('version 2')),
	]);
	return `after ${Date.now() - began} ms`;
});
await step('both change one comment at once', async () => {
	await pressAt(0.2, 0.55);
	await b.type(field, 'Base');
	await b.type(field, enter);
	await inApp(pin('Base'));
	await app.page.click(pin('Base'));
	await app.page.click('.words[title="Edit"]');
	await app.page.fill(field, 'Base in green');
	await b.click(pin('Base'));
	await b.click('.words[title="Edit"]');
	await b.see(field);
	await b.type(field, ' and larger');
	await app.page.press(field, 'Enter');
	await b.until('the app’s', async () => read('comments.json').includes('Base in green'));
	await b.type(field, enter);
	await b.until('both', async () =>
		read('comments.json').includes('Base in green\\nBase and larger'),
	);
	await b.see('p.note', 'Both are here');
	const words = await b.js(
		'() => document.querySelector(\'textarea[aria-label="Your comment"]\').value',
	);
	await b.shot(`try-shots/${name}-both.png`);
	await b.type(field, enter);
	return JSON.stringify(words);
});
await step('half a comment is back after a reload, and a pencil in the app', async () => {
	await b.gone(field);
	await pressAt(0.2, 0.3);
	await b.type(field, 'Half wri');
	const pencil = await inApp('button[title="Go on writing"]');
	await wait(500);
	await b.reload();
	await b.see(field, 'Half wri');
	const focus = await b.js('() => document.activeElement.localName');
	return `pencil after ${pencil} ms, focus on ${focus}`;
});
await step('the app closes: it says so, and keeps what’s typed', async () => {
	await app.quit();
	const said = await b.see('p.closed', 'The app is closed');
	await b.type(field, 'tten while closed');
	const off = await b.js('() => document.querySelector("button.main").disabled');
	await b.shot(`try-shots/${name}-closed.png`);
	return `said after ${said} ms, sending off: ${off}`;
});
await step('the app is back: it goes on by itself', async () => {
	app = await openApp(data);
	const live = await b.see('p.live', 'Live', 15_000);
	await b.see(field, 'Half written while closed');
	const pencil = await inApp('button[aria-label="Go on writing: Half written while closed"]');
	await b.type(field, enter);
	const kept = await inApp(pin('Half written while closed'));
	return `live ${live} ms after the app, the pencil ${pencil} ms later, the comment after ${kept} ms`;
});
await step('the server is killed under both', async () => {
	await app.page.fill('textarea[aria-label^="Message"]', 'Make the header');
	const box = await app.page.locator('.glass').boundingBox();
	await app.page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.3);
	await app.page.fill(field, 'Half in the app');
	await b.see('button[title="Go on writing"]');
	execSync('pkill -9 -f server/start.ts');
	await b.see('p.live', 'Live', 15_000);
	await wait(1500);
	await app.page.waitForSelector(field, { timeout: 15_000 });
	const back = [
		await app.page.inputValue(field),
		await app.page.inputValue('textarea[aria-label^="Message"]'),
	];
	if (back.join('|') !== 'Half in the app|Make the header') throw new Error(JSON.stringify(back));
	return JSON.stringify(back);
});
await step('the app quits with half of each written', async () => {
	await app.page.fill('textarea[aria-label^="Message"]', 'Make the header green');
	await app.page.locator(field).pressSequentially(' again');
	await app.quit();
	app = await openApp(data);
	await app.page.waitForSelector(field, { timeout: 15_000 });
	const back = [
		await app.page.inputValue(field),
		await app.page.inputValue('textarea[aria-label^="Message"]'),
	];
	await app.page.screenshot({ path: `try-shots/${name}-app-back.png` });
	if (back.join('|') !== 'Half in the app again|Make the header green')
		throw new Error(JSON.stringify(back));
	return JSON.stringify(back);
});
for (const [what, path, ready] of [
	['the prototype', '/open/order', 'p.live'],
	['the chat too', '/', '.box textarea'],
]) {
	await step(`eight tabs with ${what}`, async () => {
		const [first] = await b.tabs();
		const took = [];
		for (let one = 0; one < 8; one++) {
			await b.tab();
			const began = Date.now();
			await b.go(`${origin}${path}`);
			await b.see(ready, undefined, 15_000);
			await b.see('iframe');
			took.push(Date.now() - began);
		}
		const hidden = execSync(
			`lsof -nP -iTCP:${new URL(origin).port} -sTCP:ESTABLISHED | grep -c -- '->' || true`,
		)
			.toString()
			.trim();
		writeFileSync(
			join(folder, 'versions/3.html'),
			readFileSync(join(folder, 'versions/1.html'), 'utf8').replace(
				'Pickup in 8',
				`Pickup in ${took.length}`,
			),
		);
		const seen = await b.until('version 3', async () => (await b.title()).includes('version 3'));
		await b.to(first);
		const other = await b.until('version 3 there', async () =>
			(await b.title()).includes('version 3'),
		);
		execSync(`rm '${join(folder, 'versions/3.html')}'`);
		return `loaded in ${took.join(', ')} ms; a new version after ${seen} ms, in the first tab ${other} ms after going back; connections ${hidden}`;
	});
}
await b.quit();
await app.quit();
console.log(failed ? `${failed} failed` : 'All went well');
process.exit(failed ? 1 : 0);
