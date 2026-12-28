// Starts the code under trial on a folder of its own, and gives a browser to open it in.
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { type Browser, type BrowserContextOptions, chromium, firefox, type Page, webkit } from '@playwright/test';
import { bigger, directions, pageOf } from './pages.ts';
export const isSafari = process.env.BROWSER === 'webkit';
export const out = resolve('trial-out');
const hour = 3_600_000;
export type Kind = 'fresh' | 'empty' | 'old' | 'one' | 'three' | 'many' | 'nine';
const letters = [...'ABCDEFGHI'];
const said = { claude: 'claude', state: 'done' };
const place = { x: 20, y: 760, width: 130, height: 48 };
const pay = [{ name: 'Button “Check out”', selector: '#pay', tag: 'button', text: 'Check out' }];
const size = { name: 'phone', width: 390, height: 844 };
const made = new Date(Date.now() - hour).toISOString();
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

export function fill(data: string, kind: Kind) {
	if (kind === 'fresh') return;
	mkdirSync(join(data, 'prototypes'), { recursive: true });
	if (kind === 'empty') return;
	const folder = join(data, 'prototypes/order');
	const put = (path: string, page: string, ago: number) => { const file = join(folder, 'versions', path); mkdirSync(join(file, '..'), { recursive: true }); writeFileSync(file, page); const at = (Date.now() - ago * hour) / 1000; utimesSync(file, at, at); };
	const keep = (name: string, what: unknown) => writeFileSync(join(folder, name), JSON.stringify(what, null, '\t'));
	if (kind === 'old') {
		// As the app before this one kept it.
		put('1.html', pageOf('A'), 9); put('2.html', pageOf('A', bigger), 5); put('3.html', pageOf('A', `${bigger}h1{color:#166534}`), 2);
		mkdirSync(join(folder, 'pictures')); writeFileSync(join(folder, 'pictures/comment-one.png'), png);
		keep('comments.json', [
			{ id: 'comment-one', words: 'Show the total on this button', made, version: 3, size, on: pay, place, picture: 'pictures/comment-one.png' },
			{ id: 'comment-two', words: 'Make the name green', made, version: 2, size, on: [{ name: 'Heading “Riverside Coffee”', selector: 'h1', tag: 'h1', text: 'Riverside Coffee' }], place, sent: { in: 'turn-two', begun: true }, answer: { says: 'The name is green now.', done: true, version: 3 } },
		]);
		keep('chat.json', { sessions: {}, turns: [
			{ id: 'turn-one', ask: 'Make the prices bigger', agent: 'claude', state: 'done', said: ['The prices are bigger.'], version: 2, from: 1, began: Date.now() - 5 * hour, unchecked: { says: 'Claude Code reached its limit. It resets at 4 AM.' } },
			{ id: 'turn-two', ask: '', comments: [{ id: 'comment-two', words: 'Make the name green', made, version: 2, size, on: pay, place, answer: { says: 'The name is green now.', done: true, version: 3 } }], agent: 'claude', state: 'done', said: ['The name is green.'], version: 3, from: 2, began: Date.now() - 2 * hour },
		] });
		keep('unsent.json', [{ id: 'comment-half', words: 'Half written', at: Date.now() - 5000, about: { version: 3, size, on: [{ name: 'Button “Change the pickup time”', selector: '#change', tag: 'button', text: 'Change' }], place } }, { id: 'chat', words: '', at: 1 }]);
		return;
	}
	const count = { one: 1, three: 3, many: 7, nine: 9 }[kind];
	const all = letters.slice(0, count);
	for (const [at, letter] of all.entries()) put(letter === 'A' ? '1.html' : `${letter}/1.html`, pageOf(letter), 6 - at * 0.1);
	const b = kind === 'one' ? '' : 'B/';
	const of = kind === 'one' ? 'A' : 'B';
	put(`${b}2.html`, pageOf(of, bigger), 1);
	put(`${b}3.html`, pageOf(of, `${bigger}button{border-radius:22px}`), 0.2);
	keep('versions.json', kind === 'one' ? {} : Object.fromEntries(all.map((letter) => [letter, { is: directions[letter]?.is }])));
	const on = (id: string, version: string, step: number, words: string) => ({ id, words, made, version, step, size, on: pay, place });
	keep('comments.json', kind === 'one' ? [{ ...on('comment-one', 'A', 3, 'Show the total on this button'), sent: { in: 'turn-three', begun: true }, answer: { says: 'It says $10.00 now.', done: true, step: 3 } }] : [on('comment-one', 'B', 3, 'Show the total on this button'), on('comment-two', 'B', 2, 'Make this wider'), on('comment-ann', 'A', 1, 'Say how many are in the bag'), ...(kind === 'many' ? [on('comment-six', 'F', 1, 'Start with the soonest time')] : [])]);
	const turn = { ...said, agent: 'claude' };
	keep('chat.json', { sessions: {}, turns: [
		{ id: 'turn-one', ...turn, ask: kind === 'one' ? 'Make an order page for Riverside Coffee' : `Make an order page for Riverside Coffee. Show me ${kind === 'many' ? 'seven' : 'three'} versions.`, said: all.map((letter) => directions[letter]?.says ?? 'Another take on it.'), made: all.map((version, at) => ({ version, step: 1, said: at + 1 })), began: Date.now() - 6 * hour },
		{ id: 'turn-two', ...turn, ask: 'Make the prices bigger', said: ['The prices are bigger.'], on: { version: of, step: 1 }, made: [{ version: of, step: 2, said: 1 }], began: Date.now() - hour },
		{ id: 'turn-three', ...turn, ask: 'Round the corners more', said: ['Every button is round now.'], on: { version: of, step: 2 }, made: [{ version: of, step: 3, said: 1 }], began: Date.now() - 0.2 * hour },
	] });
}

let port = 5200 + Number(process.env.PORT_FROM ?? 0);
export type Running = { link: string; origin: string; data: string; heard: () => { folder: string; session: string; pictures: number; asked: string }[]; stop: (how?: 'SIGKILL') => Promise<void>; again: () => Promise<Running> };
export async function run(kind: Kind, { code = process.env.CODE || '.', data = join(out, `data-${port}`), at = port++, isFilled = false, knows = true } = {}): Promise<Running> {
	mkdirSync(data, { recursive: true });
	if (!isFilled) { fill(data, kind); writeFileSync(join(data, 'server.json'), JSON.stringify({ told: knows })); }
	const log = `${data}.heard`;
	const env = { ...process.env, PATH: [resolve('trial/bin'), process.env.PATH].join(delimiter), ARTIFACTS_DATA: data, PORT: String(at), TRIAL_HEARD: log };
	const child: ChildProcess = spawn('bun', ['server/start.ts'], { cwd: resolve(code), env, stdio: ['ignore', 'pipe', 'inherit'] });
	process.on('exit', () => child.kill());
	const link = await new Promise<string>((done, fail) => {
		let text = '';
		child.stdout?.on('data', (more) => { text += more; const found = /running at (\S+)/.exec(text); if (found?.[1]) done(found[1]); });
		child.on('exit', (how) => fail(new Error(`The server ended: ${how}`)));
	});
	const stop = (how?: 'SIGKILL') => new Promise<void>((done) => { if (child.exitCode !== null || child.signalCode) return done(); child.on('exit', () => done()); child.kill(how); });
	const heard = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : []);
	return { link, origin: new URL(link).origin, data, heard, stop, again: () => run(kind, { data, at, isFilled: true }) };
}
export const files = (app: Running, id = 'order') => {
	const folder = join(app.data, 'prototypes', id, 'versions');
	const all = readdirSync(folder, { recursive: true }).map(String).filter((one) => one.endsWith('.html')).sort();
	return Object.fromEntries(all.map((one) => [one.replace(/^(\d)/, 'A/$1').replace('.html', ''), readFileSync(join(folder, one), 'utf8')]));
};
export const kept = (app: Running, name: string, id = 'order') => { const file = join(app.data, 'prototypes', id, name); return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined; };

let browser: Browser | undefined;
export const widths: Record<string, BrowserContextOptions> = {
	desktop: { viewport: { width: 1280, height: 800 } },
	wide: { viewport: { width: 1680, height: 1000 } },
	between: { viewport: { width: 1100, height: 800 } },
	narrow: { viewport: { width: 720, height: 800 } },
	slim: { viewport: { width: 500, height: 800 } },
	beside: { viewport: { width: 700, height: 900 }, hasTouch: true, isMobile: true },
	tablet: { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true },
	phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
	small: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true },
};
export async function open(app: Running, path: string, options: BrowserContextOptions): Promise<Page> {
	browser ??= await (process.env.BROWSER === 'firefox' ? firefox : isSafari ? webkit : chromium).launch(); if (process.env.BROWSER === 'firefox') options = { ...options, isMobile: undefined };
	const context = await browser.newContext({ baseURL: app.origin, ...options });
	context.setDefaultTimeout(6000);
	const page = await context.newPage();
	await page.goto(app.link, { timeout: 25_000 });
	if (path !== '/') await page.goto(path);
	await settled(page);
	return page;
}
export const settled = (page: Page) => page.waitForFunction(() => !document.querySelector('[aria-busy="true"]') && document.readyState === 'complete', undefined, { timeout: 25_000 });
export const quit = async () => { await browser?.close(); process.exit(process.exitCode ?? 0); };
export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).first();
export const row = (page: Page, name: string | RegExp) => page.getByRole('menuitemradio', { name }).first();
export const choice = (page: Page, name: string | RegExp) => page.getByRole('tab', { name }).first();
/** The letter in the switch, and the page that shows. */
export const letter = (page: Page, one: string) => page.locator('fieldset[aria-label="Version"], [role="tablist"][aria-label="Version"]').getByRole('tab', { name: new RegExp(`^Version ${one}\\b`) });
export const frame = (page: Page) => page.locator('.screen iframe:not([inert])');
export const inside = (page: Page) => page.frameLocator('.screen iframe:not([inert])');
export async function middle(page: Page, selector: string) {
	const box = await inside(page).locator(selector).first().boundingBox();
	if (!box) throw new Error(`No ${selector} in the prototype.`);
	return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}
export async function all(jobs: (() => Promise<void>)[], most = 6) {
	const left = [...jobs];
	await Promise.all(Array.from({ length: most }, async () => { for (let job = left.shift(); job; job = left.shift()) await job(); }));
}
/** Opens B, in the switch or in the button that lists them. */
export async function openB(page: Page) {
	const tab = letter(page, 'B'); const one = button(page, /^Version: /); await tab.or(one).first().waitFor(); const isTouch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches); const press = (what: typeof tab) => (isTouch ? what.tap() : what.click());
	if (await tab.count()) return press(tab);
	await press(one); await press(row(page, /^B\b/));
}
/** Picks a size in the menu over the prototype. */
export async function pickSize(page: Page, name: string) { await page.getByRole('button', { name: /^Size: / }).click(); await row(page, name).click(); await row(page, name).waitFor({ state: 'detached' }); await page.waitForTimeout(150); }
/** Turns commenting on or off. */
export const flip = (page: Page) => page.locator('[data-commenting]').click();
type At = { x: number; y: number };
/** Drags a mouse, with Option held when it's to draw. */
export async function drag(page: Page, points: At[], draws = false) { const [first, ...rest] = points; if (!first) return; await page.mouse.move(first.x, first.y); if (draws) { await page.keyboard.down('Alt'); await page.locator('.glass.pencil').waitFor(); } await page.mouse.down(); for (const { x, y } of rest) { await page.mouse.move(x, y); await page.waitForTimeout(8); } await page.mouse.up(); if (draws) await page.keyboard.up('Alt'); }
