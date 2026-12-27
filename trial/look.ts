// Pictures before and after, light and dark, and the two side by side on sheets to look at.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Locator, type Page } from '@playwright/test';
import { all, button, inside, type Kind, kept, middle, open, openB, out, quit, type Running, run, settled, widths } from './app.ts';
import { older, toList } from './hands.ts';
const field = (page: Page) => page.getByRole('textbox', { name: /^Your (comment|reply)$/ });
const isTouch = (page: Page) => page.evaluate(() => matchMedia('(pointer: coarse)').matches);
const press = async (page: Page, what: Locator) => { await what.waitFor(); await page.waitForTimeout(250); if (await isTouch(page)) await what.tap(); else await what.click(); };
const add = async (page: Page, part: string, words: string) => { const { x, y } = await middle(page, part); if (await isTouch(page)) await page.touchscreen.tap(x, y); else { await page.mouse.move(x - 3, y); await page.mouse.click(x, y); } await field(page).waitFor(); await page.locator('.marks em').first().waitFor(); await field(page).fill(words); await press(page, button(page, /^Add comment/)); await field(page).waitFor({ state: 'detached' }); await page.waitForTimeout(200); };
type One = { words: string; answer?: object; deleted?: string; closed?: string; replies?: { answer?: object }[] };
const answered = async (app: Running, count: number) => { for (let n = 0; n < 300; n++) { const done = (kept(app, 'comments.json') as One[]).filter((one) => (one.replies?.at(-1) ?? one).answer).length; if (done >= count) return; await new Promise((go) => setTimeout(go, 100)); } throw new Error('Not answered'); };
const three = async (page: Page) => { await add(page, '#change', 'Say when it’s ready, not only “Change”'); await add(page, 'li:nth-child(4) h2', 'Put a photo here'); await add(page, 'li:nth-child(2) h2', 'Make the names bigger'); };
const pin = (page: Page, name: RegExp) => page.locator('.ground').getByRole('button', { name }).first();
const rested = async (page: Page) => { for (let n = 0; n < 100 && (await page.getByText('On it', { exact: true }).or(page.getByText(/ is on it$/)).count()); n++) await page.waitForTimeout(100); await page.waitForTimeout(700); };
type Scene = { kind?: Kind; path?: string; sizes: string[]; ready: (page: Page, app: Running) => Promise<unknown> };
const scenes: Record<string, Scene> = {
	waiting: { sizes: ['desktop', 'narrow'], ready: three },
	answered: { sizes: ['desktop', 'narrow'], ready: async (page, app) => { await three(page); await answered(app, 4); await rested(page); } },
	'check-open': { sizes: ['desktop'], ready: async (page, app) => { await three(page); await answered(app, 4); await rested(page); if (await page.locator('#comments').count()) await page.keyboard.press('Escape'); await press(page, pin(page, /^Comment \d, done: Say when/)); await page.waitForTimeout(400); } },
	'next-step': { sizes: ['desktop'], ready: async (page, app) => { await three(page); await answered(app, 4); await rested(page); if (await page.locator('#comments').count()) await page.keyboard.press('Escape'); await page.getByRole('textbox', { name: /^Message to/ }).fill('Make the prices bigger'); await page.keyboard.press('Enter'); await page.waitForTimeout(1500); await rested(page); } },
	versions: { kind: 'three', sizes: ['wide'], ready: async (page) => { await openB(page); await page.waitForTimeout(500); } },
	'browser-list': { path: '/open/order', sizes: ['desktop', 'phone'], ready: async (page, app) => { await three(page); await answered(app, 4); await rested(page); await page.locator('#comments').waitFor(); } },
	'browser-note': { path: '/open/order', sizes: ['desktop', 'phone'], ready: async (page, app) => { await three(page); await answered(app, 4); await rested(page); await page.locator('#comments').waitFor(); await page.keyboard.press('Escape'); await press(page, pin(page, /not done/)); await page.waitForTimeout(400); } },
};
const held = async (page: Page, app: Running) => { const other = await open(app, '/', { ...widths.desktop }); await other.getByRole('textbox', { name: /^Message to/ }).fill('Hold on'); await page.bringToFront(); };
const back = async (page: Page) => { await press(page, button(page, /^Back to/)); await page.waitForTimeout(600); };
Object.assign(scenes, {
	'older-chat': { sizes: ['desktop'], ready: async (page) => { await older(page, 2); await add(page, '#change', 'Say when it’s ready, not only “Change”'); await page.getByRole('textbox', { name: /^Message to/ }).fill('Hold on'); await back(page); } },
	'older-versions': { kind: 'three', sizes: ['wide'], ready: async (page) => { await openB(page); await older(page, 2); await add(page, '#change', 'Say when it’s ready, not only “Change”'); await page.getByRole('tab', { name: /^Version A/ }).click(); await page.waitForTimeout(600); } },
	'older-list': { path: '/open/order', sizes: ['desktop', 'phone'], ready: async (page, app) => { await held(page, app); await older(page, 2); await add(page, '#change', 'Say when it’s ready, not only “Change”'); await back(page); await toList(page); await page.waitForTimeout(400); } },
} satisfies Record<string, Scene>);
const only = new RegExp(process.env.ONLY || '.'); const looks = ['light', 'dark'] as const;
const jobs = Object.entries(scenes).filter(([name]) => only.test(name)).flatMap(([name, { kind = 'one', path = '/', sizes, ready }]) => sizes.flatMap((size) => looks.flatMap((colorScheme) => (['before', 'after'] as const).map((side) => async () => {
	const app = await run(kind, { code: side === 'before' ? '../before' : '.' }); const page = await open(app, path, { ...widths[size], deviceScaleFactor: 2, colorScheme }); await settled(page); await inside(page).locator('h1').first().waitFor(); await page.waitForTimeout(300);
	await ready(page, app).catch((error) => console.log(`WRONG ${name} ${size} ${side}: ${(error as Error).message.split('\n')[0]}`)); await page.waitForTimeout(500); await page.mouse.move(2, 2); await page.waitForTimeout(150); await page.screenshot({ path: join(out, `${name}-${size}-${colorScheme}-${side}.png`) }); await page.context().close(); await app.stop();
}))));
await all(jobs, 6);
const browser = await chromium.launch(); const pictures = readdirSync(out).filter((one) => one.endsWith('-before.png'));
await all(pictures.map((picture) => async () => { const page = await browser.newPage({ viewport: { width: 100, height: 100 } }); const name = picture.replace('-before.png', ''); const img = (side: string) => `<figure style="margin:0"><figcaption>${name} · ${side}</figcaption><img style="${/phone/.test(name) ? 'width:390px' : 'width:900px'}" src="data:image/png;base64,${readFileSync(join(out, `${name}-${side}.png`)).toString('base64')}"></figure>`; await page.setContent(`<body style="margin:8px;display:inline-flex;gap:12px;font:12px sans-serif;background:#ccc">${img('before')}${img('after')}`); await page.waitForTimeout(80); await page.locator('body').screenshot({ path: join(out, `sheet-${name}.png`) }); await page.close(); }), 4);
writeFileSync(join(out, 'done.txt'), `${jobs.length}`); await browser.close(); await quit();
