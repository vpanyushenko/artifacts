// What the first review found, tried in one engine: a fixed size's edges, the list and a notice zoomed in, and what's left listening.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, flip, frame, inside, type Kind, middle, open, out, pickSize, quit, type Running, run, widths } from './app.ts';
mkdirSync(join(out, 'failed'), { recursive: true });
const engine = process.env.BROWSER || 'chromium';
const shots = process.env.SIDE === 'shots';
type Does = (page: Page, app: Running) => Promise<unknown>;
const tries: { name: string; path: string; kind: Kind; code: string; dark: boolean; size: string; does: Does }[] = [];
const attempt = (name: string, does: Does, more: object = {}) => tries.push({ name, does, path: '/', kind: 'one', code: '.', dark: false, size: 'desktop', ...more });
function check(is: unknown, what: string): asserts is { if (!is) throw new Error(what); }
const near = (a: number, b: number, by = 1.5) => Math.abs(a - b) <= by;
const until = async (page: Page, what: string, is: () => Promise<unknown>) => { for (let at = 0; at < 60; at++) { if (await is().catch(() => false)) return; await page.waitForTimeout(80); } throw new Error(`Not so: ${what}`); };
const back = (page: Page) => page.getByRole('button', { name: /^Zoomed to/ });
const percent = async (page: Page) => ((await back(page).count()) ? Number.parseInt((await back(page).innerText()).trim(), 10) : 100);
const turn = async (page: Page, dx: number, dy: number, times: number) => { for (let at = 0; at < times; at++) { await page.mouse.wheel(dx, dy); await page.waitForTimeout(20); } await page.waitForTimeout(150); };
const pinch = async (page: Page, dy: number, times: number) => { await page.keyboard.down('Control'); await turn(page, 0, dy, times); await page.keyboard.up('Control'); };
const box = async (page: Page, what: string) => { const it = await page.locator(what).last().boundingBox(); if (!it) throw new Error(`no ${what}`); return { ...it, right: it.x + it.width, bottom: it.y + it.height }; };
const stage = (page: Page) => box(page, 'section[aria-label="Prototype"] > div');
const its = (page: Page) => box(page, 'iframe:not([inert])');
const scrolled = (page: Page) => inside(page).locator('html').evaluate(() => scrollY);
const list = async (page: Page) => { await page.locator('button[aria-controls="comments"]').click(); await page.locator('#comments').waitFor(); await page.waitForTimeout(250); };
const corner = async (page: Page, across: number, down: number) => { const s = await stage(page); const f = await its(page); await page.mouse.move(Math.max(s.x, f.x) + across * (Math.min(s.right, f.right) - Math.max(s.x, f.x)), Math.max(s.y, f.y) + down * (Math.min(s.bottom, f.bottom) - Math.max(s.y, f.y))); };
const notice = async (page: Page) => { const at = await middle(page, '#change'); await page.mouse.click(at.x, at.y); await page.getByRole('textbox', { name: 'Your comment' }).fill('It stops at its limit'); await page.keyboard.press('Enter'); await page.getByText('reached your limit').first().waitFor({ timeout: 20_000 }); };
const told = 'div[role="status"]:has(button[aria-label="Close"])';

if (!shots) {
	for (const using of [false, true]) attempt(`Desktop ends at its own edges and scrolls there, ${using ? 'in the page' : 'commenting'}`, async (page) => {
		await pickSize(page, 'Desktop'); if (using) await flip(page); const s = await stage(page); await corner(page, 0.5, 0.5); await pinch(page, -30, 8); check((await percent(page)) === 400, `${await percent(page)}%`);
		await turn(page, 0, 300, 12); let f = await its(page); check(near(f.bottom, s.bottom), `bottom ${JSON.stringify([f, s])}`); check((await scrolled(page)) > 20, `scrolled ${await scrolled(page)}`);
		await turn(page, 0, -300, 25); f = await its(page); check(near(f.y, s.y) && (await scrolled(page)) === 0, `top ${JSON.stringify([f, s])} ${await scrolled(page)}`);
		await turn(page, 400, 0, 12); f = await its(page); check(near(f.right, s.right), `right ${JSON.stringify([f, s])}`); await turn(page, -400, 0, 20); f = await its(page); check(near(f.x, s.x), `left ${JSON.stringify([f, s])}`);
	});
	attempt('Desktop a little zoomed scrolls the page at once, as all its height shows', async (page) => { await pickSize(page, 'Desktop'); await corner(page, 0.5, 0.5); await pinch(page, -10, 2); const was = await its(page); check(was.height < (await stage(page)).height, 'too tall for this'); await turn(page, 0, 60, 3); const now = await its(page); check(near(was.y, now.y, 0.6) && (await scrolled(page)) > 20, `${was.y} ${now.y} ${await scrolled(page)}`); });
	attempt('a Phone in a wide window stays under the pointer, and in sight', async (page) => {
		await pickSize(page, 'Phone'); const s = await stage(page); const whole = await its(page); const was = await middle(page, '#change'); await page.mouse.move(was.x, was.y); await pinch(page, -10, 5); let now = await middle(page, '#change'); check(near(now.x, was.x, 2) && near(now.y, was.y, 2), `165% ${JSON.stringify([was, now])}`);
		const wasAt = await its(page); check(wasAt.width < s.width, 'wider than the stage'); await turn(page, 100, 0, 3); check(near((await its(page)).x, wasAt.x, 0.6), 'all its width shows, and it moved');
		await pinch(page, -30, 8); now = await middle(page, '#change'); check((await percent(page)) === 400 && near(now.x, was.x, 2) && near(now.y, was.y, 2), `400% ${JSON.stringify([was, now])}`);
		await turn(page, -400, 0, 12); let f = await its(page); check(near(f.x, s.x), `left ${JSON.stringify([f, s])}`); await turn(page, 400, 0, 12); f = await its(page); check(f.width < s.width ? near(f.x, s.x) : near(f.right, s.right), `right ${JSON.stringify([f, s])}`);
		await pinch(page, 30, 12); f = await its(page); check((await percent(page)) === 100 && near(f.x, whole.x) && near(f.y, whole.y), `whole ${JSON.stringify([f, whole])}`);
		await page.mouse.move(s.x + 30, s.y + 200); await pinch(page, -20, 5); f = await its(page); check(f.x < s.right - 100 && f.right > s.x + 100 && near(f.x, whole.x), `over the gray ${JSON.stringify([f, whole])}`); await back(page).click(); await until(page, 'whole again', async () => near((await its(page)).x, whole.x) && near((await its(page)).width, whole.width));
	}, { path: '/open/order' });
	attempt('a Tablet in a wide window goes from edge to edge, and no further', async (page) => { await pickSize(page, 'Tablet'); const s = await stage(page); const was = await middle(page, '#change'); await page.mouse.move(was.x, was.y); await pinch(page, -30, 8); const now = await middle(page, '#change'); check(near(now.x, was.x, 3.1) && near(now.y, was.y, 3.1), `400% ${JSON.stringify([was, now])}`); for (const [dx, side] of [[-400, 'x'], [400, 'right']] as const) { await turn(page, dx, 0, 12); const f = await its(page); check(f.width > s.width && near(f[side], s[side]), `${side} ${JSON.stringify([f, s])}`); } for (const [dy, side] of [[400, 'bottom'], [-400, 'y']] as const) { await turn(page, 0, dy, 14); const f = await its(page); check(near(f[side], s[side]), `${side} ${JSON.stringify([f, s])}`); } }, { path: '/open/order' });
	for (const size of ['Fill', 'Phone', 'Desktop']) attempt(`the list is at the stage's right however it's zoomed, ${size}`, async (page) => {
		await pickSize(page, size); const seen = async (when: string) => { await list(page); const l = await box(page, '#comments'); const s = await stage(page); check(near(l.right, s.right - 8) && near(l.y, s.y + 6) && l.x >= s.x + 7 && l.bottom <= s.bottom, `${when} ${JSON.stringify([l, s])}`); await page.keyboard.press('Escape'); await page.locator('#comments').waitFor({ state: 'detached' }); };
		await seen('whole'); for (const [across, down] of [[0.02, 0.02], [0.98, 0.98], [0.5, 0.5]] as const) { await corner(page, across, down); await pinch(page, -20, 5); await seen(`at ${across}, ${down}`); await page.locator('.glass').focus(); await page.keyboard.press('0'); await until(page, 'whole', async () => !(await back(page).count())); }
	});
	for (const size of ['Fill', 'Desktop']) attempt(`a notice is in sight however it's zoomed, ${size}`, async (page) => {
		await pickSize(page, size); await notice(page); const seen = async (when: string) => { const n = await box(page, told); const s = await stage(page); const f = await its(page); check(near(n.y, Math.max(s.y, f.y) + 6) && n.bottom <= s.bottom && n.x >= s.x && n.right <= s.right, `${when} ${JSON.stringify([n, s, f])}`); };
		await seen('whole'); for (const [across, down] of [[0.02, 0.98], [0.98, 0.5]] as const) { await corner(page, across, down); await pinch(page, -20, 5); await seen(`at ${across}, ${down}`); await page.locator('.glass').focus(); await page.keyboard.press('0'); await until(page, 'whole', async () => !(await back(page).count())); }
	}, { path: '/open/order' });
	if (engine === 'chromium') attempt('nothing is left listening once the stage goes', async (page) => {
		const cdp = await page.context().newCDPSession(page); const count = async () => { const { result } = await cdp.send('Runtime.evaluate', { expression: 'window' }); const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId ?? '' }); return listeners.filter(({ type }) => type === 'keydown').length; };
		await page.keyboard.press('a'); const was = await count(); for (let n = 0; n < 4; n++) { await page.setViewportSize({ width: 500, height: 800 }); await page.waitForTimeout(150); await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(150); await page.keyboard.press('a'); } const now = await count(); console.log(`      keydown listeners: ${was}, then ${now}`); check(was === now, `${was} ${now}`);
	});
} else {
	for (const [side, code] of [['before', '../before'], ['after', '.']] as const) for (const dark of [false, true]) {
		const shot = (page: Page, name: string) => page.screenshot({ path: join(out, `${name}-${side}-${dark ? 'dark' : 'light'}.png`) });
		const more = { code, dark };
		attempt(`${side} list ${dark}`, async (page) => { await corner(page, 0.05, 0.1); await pinch(page, -14, 5); await list(page); await page.mouse.move(2, 2); await page.waitForTimeout(700); await shot(page, 'list'); }, more);
		attempt(`${side} desktop ${dark}`, async (page) => { await pickSize(page, 'Desktop'); await corner(page, 0.2, 0.6); await pinch(page, -25, 4); await turn(page, 0, 300, 14); await page.mouse.move(2, 2); await page.waitForTimeout(700); await shot(page, 'desktop'); }, more);
		attempt(`${side} notice ${dark}`, async (page) => { await notice(page); await corner(page, 0.05, 0.98); await pinch(page, -14, 5); await page.mouse.move(2, 2); await page.waitForTimeout(700); await shot(page, 'notice'); }, { ...more, path: '/open/order' });
	}
}
const wrong: string[] = [];
const [part = 0, of = 1] = (process.env.PART ?? "0/1").split("/").map(Number);
await all(tries.filter(({ name }, at) => at % of === part && name.includes(process.env.ONLY ?? "")).map(({ name, does, kind, path, code, dark, size }) => async () => {
	const began = Date.now(); const app = await run(kind, { code }); let page: Page | undefined; const problems: string[] = [];
	try { page = await open(app, path, { ...widths[size], colorScheme: dark ? 'dark' : 'light' }); page.on('pageerror', ({ message }) => problems.push(message)); await does(page, app); if (problems.length) throw new Error(`Errors in the page: ${problems.join('; ')}`); console.log(`ok    ${name} (${Date.now() - began} ms)`); }
	catch (error) { wrong.push(name); console.log(`WRONG ${name}\n      ${(error as Error).message.split('\n').slice(0, 4).join('\n      ')} ${problems.join('; ')}`); await page?.screenshot({ path: join(out, 'failed', `${engine}-${name.replace(/[^\w]+/g, '-').slice(0, 60)}.png`) }).catch(() => undefined); }
	await page?.context().close(); await app.stop();
}), 4);
console.log(wrong.length ? `\n${wrong.length} of ${tries.length} wrong` : `\nAll ${tries.length} right`); if (wrong.length) process.exitCode = 1; await quit();
