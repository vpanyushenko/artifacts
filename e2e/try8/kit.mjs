// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { _electron, chromium } from '@playwright/test';

export const wait = (ms) => new Promise((done) => setTimeout(done, ms));
export const home = mkdtempSync(join(tmpdir(), 'try8-'));
export const data = join(home, 'data');
export const order = join(data, 'prototypes/order');
process.env.TRY_HOME = home;
process.env.PATH = `${join(import.meta.dirname, 'bin')}${delimiter}${process.env.PATH}`;
export const mode = (to) => writeFileSync(join(home, 'mode.json'), JSON.stringify(to));
export const asks = () => {
	const folder = join(home, 'asks');
	if (!existsSync(folder)) return [];
	const all = readdirSync(folder);
	return all
		.filter((name) => name.endsWith('.json'))
		.sort((a, b) => Number.parseInt(a) - Number.parseInt(b))
		.map((name) => ({
			...JSON.parse(readFileSync(join(folder, name), 'utf8')),
			pictures: all
				.filter((one) => one.startsWith(`${name.slice(0, -5)}-`))
				.map((one) => join(folder, one)),
		}));
};
export const read = (file) =>
	existsSync(join(order, file)) ? readFileSync(join(order, file), 'utf8') : '';
export const kept = () => JSON.parse(read('comments.json') || '[]');
export const versions = () => readdirSync(join(order, 'versions')).length;

export async function openApp({ width = 1360, height = 860, scheme = 'light' } = {}) {
	const app = await _electron.launch({
		args: ['.'],
		env: { ...process.env, ARTIFACTS_DATA: data, ARTIFACTS_HEADLESS: '1' },
	});
	const said = [];
	app.process().stdout.on('data', (part) => said.push(String(part)));
	const page = await app.firstWindow();
	page.setDefaultTimeout(8000);
	page.on('pageerror', (error) => console.log('  PAGE ERROR', error.message));
	await page.waitForSelector('.glass, iframe', { timeout: 60_000 });
	await app.evaluate(
		({ BrowserWindow }, to) => BrowserWindow.getAllWindows()[0].setContentSize(to.width, to.height),
		{ width, height },
	);
	await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
	await wait(600);
	return {
		app,
		page,
		async link() {
			const before = said.join('').length;
			await page.click('a[aria-label="Open in your browser"]');
			for (let turn = 0; turn < 100; turn++) {
				const found = said
					.join('')
					.slice(before)
					.match(/opened (\S+)/)?.[1];
				if (found) return found;
				await wait(50);
			}
			throw new Error('It opened nothing.');
		},
		quit: () =>
			app
				.evaluate(({ app }) => app.quit())
				.catch(() => {})
				.then(() => wait(1200)),
		kill: async () => {
			app.process().kill('SIGKILL');
			await wait(1500);
		},
	};
}
let chrome;
export async function openBrowser(
	link,
	{ width = 1280, height = 800, phone = false, scheme = 'light' } = {},
) {
	chrome ??= await chromium.launch();
	const context = await chrome.newContext({
		viewport: { width, height },
		colorScheme: scheme,
		reducedMotion: 'reduce',
		deviceScaleFactor: phone ? 2 : 1,
		...(phone && { isMobile: true, hasTouch: true }),
	});
	const page = await context.newPage();
	page.setDefaultTimeout(8000);
	page.on('pageerror', (error) => console.log('  PAGE ERROR', error.message));
	await page.goto(link);
	await page.waitForSelector('.glass');
	await wait(500);
	return page;
}
export async function shot(page, name) {
	const whole = (await page.screenshot({ type: 'jpeg', quality: 78 })).toString('base64');
	for (let at = 0; at < whole.length; at += 6000)
		console.log(`PIC ${name} ${whole.slice(at, at + 6000)}`);
}
let failed = 0;
export async function step(label, does) {
	const began = Date.now();
	try {
		console.log(`ok  ${label}: ${(await does()) ?? ''} (${Date.now() - began} ms)`);
	} catch (error) {
		failed += 1;
		console.log(
			`NO  ${label}: ${String(error.message).split('\n').slice(0, 4).join(' | ').slice(0, 500)}`,
		);
	}
}
export const end = async () => {
	await chrome?.close();
	console.log(failed ? `${failed} went wrong` : 'All of it held.');
	process.exit(failed ? 1 : 0);
};
export function must(what, is) {
	if (!is) throw new Error(what);
}
export async function until(what, test, ms = 8000) {
	const began = Date.now();
	for (;;) {
		const found = await test();
		if (found) return found;
		if (Date.now() - began > ms) throw new Error(`never: ${what}`);
		await wait(40);
	}
}
/** Where a part of the prototype is on the window's page: its frame can be shown smaller than it is. */
async function spot(page, selector) {
	// Another version can take its place as it's looked at.
	const frame = await until('a page', async () => {
		const one = await page.waitForSelector('iframe:not(.waiting)');
		return (await one.contentFrame().catch(() => null)) && one;
	});
	const inner = await (await frame.contentFrame()).$eval(selector, (one) => {
		const { x, y, width, height } = one.getBoundingClientRect();
		return [x + width / 2, y + height / 2, innerWidth];
	});
	const [left, top, width] = await frame.evaluate((one) => {
		const { x, y, width } = one.getBoundingClientRect();
		return [x, y, width];
	});
	const scale = width / inner[2];
	return [left + inner[0] * scale, top + inner[1] * scale];
}
export async function begin(page, selector, words) {
	if (await page.$('.markup > section:not(#comments)')) await page.keyboard.press('Escape');
	await closeList(page);
	await page.mouse.click(...(await spot(page, selector)));
	await page.waitForSelector('textarea[aria-label="Your comment"]');
	await page.fill('textarea[aria-label="Your comment"]', words);
}
export async function comment(page, selector, words) {
	await begin(page, selector, words);
	await page.keyboard.press('Enter');
	await until(`the comment “${words}”`, () => kept().some((one) => one.words === words));
	await page.waitForSelector('textarea[aria-label="Your comment"]', { state: 'detached' });
}
export const sendButton = 'button[data-keeps-open]';
export const pins = (page) =>
	page.$$eval('.markup > button', (all) =>
		all.map(
			(one) =>
				`${one.className.replace(/svelte-\S+/g, '').trim() || 'new'}|${one.getAttribute('aria-label')}`,
		),
	);
export const closeList = async (page) => {
	if (await page.$('#comments')) await page.click('button[aria-controls="comments"]');
};
/** Nothing is asked or waits, as the chat's file has it. */
export const isQuiet = () => {
	const { turns = [] } = JSON.parse(read('chat.json') || '{}');
	return turns.length > 0 && turns.every(({ state }) => state !== 'working' && state !== 'waiting');
};
