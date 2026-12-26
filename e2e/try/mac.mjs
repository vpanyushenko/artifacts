// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
// Temporary: tries the real app on a GitHub Mac, with stand-ins for both agents.
import { execSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { _electron } from '@playwright/test';

mkdirSync('mac', { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const bin = join(import.meta.dirname, 'bin');
const env = {
	...process.env,
	PATH: `${bin}${delimiter}${process.env.PATH}`,
	ARTIFACTS_DATA: join(tmpdir(), 'try-data'),
};
const say = (...words) => console.log(...words);
const left = () =>
	execSync("pgrep -fl 'e2e/try/bin|server/start.ts' | cut -c1-70 || true").toString().trim() ||
	'nothing';
const launch = async () => {
	const app = await _electron.launch({ args: ['.'], env });
	app.process().stdout.on('data', (d) => say('  app:', String(d).trim().slice(0, 100)));
	const page = await app.firstWindow();
	await page.waitForSelector('textarea', { timeout: 60000 });
	await wait(2000);
	return { app, page };
};
const focus = (page) =>
	page.evaluate(() => {
		const a = document.activeElement;
		return `${a.localName} ${a.getAttribute('aria-label') ?? a.textContent.slice(0, 20)} ring=${a.matches(':focus-visible')} window=${document.hasFocus()}`;
	});
const second = () =>
	new Promise((done) =>
		spawn('node_modules/.bin/electron', ['.'], { env, stdio: 'ignore' }).once('close', done),
	);
let { app, page } = await launch();
say('at start:', await focus(page));
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
await page.evaluate(() => {
	window.log = [];
	const t0 = performance.now();
	const add = (what) =>
		window.log.push(
			`${Math.round(performance.now() - t0)} ${what} active=${document.activeElement?.localName} focus=${document.hasFocus()}`,
		);
	for (const type of ['blur', 'focus'])
		window.addEventListener(type, (e) => e.target === window && add(`window ${type}`));
	document.addEventListener('visibilitychange', () => add(document.visibilityState));
	document.addEventListener('focusin', (e) => add(`focusin ${e.target.localName}`), true);
});
const back = async (what, name) => {
	await wait(600);
	const before = await focus(page);
	await page.evaluate(() => {
		window.log.length = 0;
	});
	await app.evaluate(({ app }) => app.hide());
	await wait(1500);
	await second();
	await wait(1200);
	say(
		`${name} ${what}\n  before: ${before}\n  back:   ${await focus(page)}\n  ${(await page.evaluate(() => window.log)).join('\n  ')}`,
	);
	await page.screenshot({ path: `mac/${name}-${what}.png` });
};
const cases = async (name) => {
	await page.focus('textarea');
	await back('box', name);
	await page.evaluate(() => document.activeElement.blur());
	await back('nowhere', name);
	await page.focus('hr');
	await back('divider', name);
	await page.focus('input[type=radio]:checked');
	await back('size', name);
};
await cases('built');
await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
await page.click('header button');
await page.click('[role=menuitemradio]');
await page.keyboard.type('A page that splits the bill');
await page.keyboard.press('Enter');
await page.waitForSelector('text=Version 1 is ready', { timeout: 30000 });
say('made version 1');
await page.click('header button');
await wait(400);
await page.screenshot({ path: 'mac/menu.png' });
say('menu open:', await page.locator(':popover-open').count());
const at = await page.locator('iframe').boundingBox();
await page.mouse.click(at.x + 100, at.y + 300);
await wait(400);
say('menu open after a click in the prototype:', await page.locator(':popover-open').count());
await page.fill('textarea', 'very slow change');
await page.press('textarea', 'Enter');
await wait(1500);
await page.fill('textarea', 'one that waits');
await page.press('textarea', 'Enter');
await wait(500);
say('at work:', left());
app.process().kill('SIGKILL');
await wait(2500);
say('left after the app was killed:', left());
({ app, page } = await launch());
say(
	'again:',
	JSON.stringify((await page.locator('article').allInnerTexts()).slice(-2)),
	await page.title(),
);
await page.screenshot({ path: 'mac/again.png' });
await page.click('text=Ask again');
await wait(2000);
say('at work:', left());
await Promise.race([app.close(), wait(8000)]);
await wait(2500);
say('left after it quit:', left());
process.exit();
