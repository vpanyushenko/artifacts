// Pictures before and after, light and dark, at each size, and the two side by side on sheets.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Locator, type Page } from '@playwright/test';
import { all, button, inside, type Kind, letter, middle, open, out, quit, run, settled, widths } from './app.ts';
const field = (page: Page) => page.getByRole('textbox', { name: 'Your comment' });
const press = async (page: Page, what: Locator) => { await what.waitFor(); const at = await what.boundingBox(); if (!at) return; const isTouch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches); await page.waitForTimeout(250); const [x, y] = [at.x + at.width / 2, at.y + at.height / 2]; await (isTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)); };
const on = async (page: Page, what: string) => { const { x, y } = await middle(page, what); const isTouch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches); if (isTouch) await page.touchscreen.tap(x, y); else { await page.mouse.move(x - 3, y); await page.mouse.click(x, y); } await field(page).waitFor(); await page.waitForTimeout(300); };
const add = async (page: Page, what: string, words: string) => { await on(page, what); await field(page).fill(words); await press(page, button(page, /^Add comment/)); await field(page).waitFor({ state: 'detached' }); await page.waitForTimeout(200); };
const pin = (page: Page, number: number) => page.getByRole('button', { name: new RegExp(`^Comment ${number}, `) }).first();
const rest = async () => undefined;
const long = 'Say how many are left of it, and gray it out once there are none, so nobody asks for one that is sold out';
type Scene = { kind?: Kind; path?: string; sizes?: string[]; ready: (page: Page) => Promise<unknown> };
const both = ['desktop', 'narrow', 'phone']; const app = ['desktop', 'narrow'];
const scenes: Record<string, Scene> = {
	rest: { sizes: app, ready: rest },
	browser: { path: '/open/order', sizes: ['desktop', 'narrow', 'tablet', 'phone'], ready: rest },
	versions: { kind: 'three', path: '/open/order', sizes: ['desktop', 'tablet', 'phone'], ready: async (page) => { if (await letter(page, 'B').count()) await press(page, letter(page, 'B')); await page.waitForTimeout(300); } },
	writing: { path: '/open/order', sizes: [...both, 'tablet'], ready: async (page) => { await on(page, 'h1'); await field(page).fill('Bigger, please'); } },
	'writing-app': { sizes: app, ready: async (page) => { await on(page, 'li:nth-child(2) h2'); await field(page).fill('Bigger, please'); } },
	'writing-long': { path: '/open/order', sizes: both, ready: async (page) => { await on(page, 'li:nth-child(4) h2'); await field(page).fill(long); } },
	note: { path: '/open/order', sizes: [...both, 'tablet'], ready: async (page) => { await press(page, pin(page, 1)); await button(page, 'Edit or delete').waitFor(); } },
	'note-menu': { path: '/open/order', sizes: ['desktop', 'phone'], ready: async (page) => { await press(page, pin(page, 1)); await press(page, button(page, 'Edit or delete')); await page.getByRole('menuitem', { name: 'Delete' }).waitFor(); } },
	list: { path: '/open/order', sizes: both, ready: async (page) => { await add(page, 'li:nth-child(4) h2', long); await press(page, button(page, /^All comments/)); await button(page, 'Edit or delete').waitFor(); } },
	'list-edit': { path: '/open/order', sizes: ['desktop', 'phone'], ready: async (page) => { await add(page, 'li:nth-child(4) h2', 'Gray it out once it’s gone'); await press(page, button(page, /^All comments/)); await press(page, page.getByRole('button', { name: 'Edit or delete' }).nth(1)); await press(page, page.getByRole('menuitem', { name: 'Edit' })); await field(page).waitFor(); } },
	undo: { path: '/open/order', sizes: both, ready: async (page) => { await press(page, pin(page, 1)); await press(page, button(page, 'Edit or delete')); await press(page, page.getByRole('menuitem', { name: 'Delete' })); await page.getByRole('button', { name: 'Undo', exact: true }).waitFor(); } },
	'undo-list': { path: '/open/order', sizes: ['desktop', 'phone'], ready: async (page) => { await add(page, 'li:nth-child(4) h2', 'Gray it out once it’s gone'); await press(page, button(page, /^All comments/)); await press(page, page.getByRole('button', { name: 'Edit or delete' }).nth(1)); await press(page, page.getByRole('menuitem', { name: 'Delete' })); await page.getByRole('button', { name: 'Undo', exact: true }).waitFor(); } },
	history: { path: '/open/order', sizes: ['desktop', 'phone'], ready: async (page) => { await press(page, button(page, /^History/)); await page.getByRole('menuitemradio').first().waitFor(); } },
	size: { sizes: app, ready: async (page) => { await press(page, button(page, /^Size: /)); await page.getByRole('menuitemradio').first().waitFor(); } },
	many: { kind: 'many', path: '/open/order', sizes: ['desktop', 'phone'], ready: async (page) => { await press(page, page.getByRole('button', { name: /^(Version: |More versions)/ }).first()); await page.getByRole('menuitemradio').or(page.getByRole('menuitem')).first().waitFor(); } },
	removed: { kind: 'three', path: '/open/order', sizes: ['desktop', 'phone'], ready: async (page) => { await press(page, button(page, /^History of/)); await press(page, page.getByRole('menuitem', { name: /^Remove/ })); await page.getByText(/is removed$/).waitFor(); await page.waitForTimeout(500); } },
	sent: { sizes: app, ready: async (page) => { await add(page, 'li:nth-child(4) h2', long); await add(page, '#change', 'Say when it’s ready here'); await page.getByRole('region', { name: /comments? on/ }).waitFor({ timeout: 25_000 }); await page.waitForTimeout(3000); } },
	working: { sizes: app, ready: async (page) => { await page.getByRole('textbox', { name: /^Message to/ }).fill('Very slowly, very slowly: make the prices bigger'); await page.keyboard.press('Enter'); await button(page, 'Stop').waitFor(); await page.waitForTimeout(1300); } },
	divider: { sizes: ['desktop'], ready: async (page) => { const at = await page.getByRole('separator').first().boundingBox(); if (at) await page.mouse.move(at.x + at.width / 2, 400); await page.waitForTimeout(500); } },
};
const only = new RegExp(process.env.ONLY || '.'); const looks = (process.env.LOOKS || 'light,dark').split(',') as ('light' | 'dark')[];
const jobs = Object.entries(scenes).filter(([name]) => only.test(name)).flatMap(([name, { kind = 'one', path = '/', sizes = both, ready }]) => sizes.flatMap((size) => looks.flatMap((colorScheme) => (['before', 'after'] as const).map((side) => async () => {
	const its = await run(kind, { code: side === 'before' ? '../before' : '.' }); const page = await open(its, path, { ...widths[size], deviceScaleFactor: 2, colorScheme }); await settled(page); await inside(page).locator('h1').first().waitFor(); await page.waitForTimeout(300);
	await ready(page).catch((error) => console.log(`WRONG ${name} ${size} ${side}: ${(error as Error).message.split('\n')[0]}`)); await page.waitForTimeout(450); await page.screenshot({ path: join(out, `${name}-${size}-${colorScheme}-${side}.png`) }); await page.context().close(); await its.stop();
}))));
await all(jobs, 4);
const browser = await chromium.launch(); const pictures = readdirSync(out).filter((one) => one.endsWith('-before.png'));
for (const picture of pictures) { const page = await browser.newPage({ viewport: { width: 100, height: 100 } }); const name = picture.replace('-before.png', ''); const img = (side: string) => `<figure style="margin:0"><figcaption>${name} · ${side}</figcaption><img style="${/phone/.test(name) ? 'width:390px' : /tablet/.test(name) ? 'width:600px' : 'width:900px'}" src="data:image/png;base64,${readFileSync(join(out, `${name}-${side}.png`)).toString('base64')}"></figure>`; await page.setContent(`<body style="margin:8px;display:inline-flex;gap:12px;font:12px sans-serif;background:#ccc">${img('before')}${img('after')}`); await page.waitForTimeout(80); await page.locator('body').screenshot({ path: join(out, `sheet-${name}.png`) }); await page.close(); }
writeFileSync(join(out, 'done.txt'), `${jobs.length}`); await browser.close(); await quit();
