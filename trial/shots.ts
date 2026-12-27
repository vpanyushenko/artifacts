// Pictures of History, light and dark, at each width.
import { join } from 'node:path';
import type { BrowserContextOptions, Page } from '@playwright/test';
import { all, open, out, quit, widths } from './app.ts';
import { serve } from './steps.ts';
const history = (page: Page) => page.getByRole('button', { name: /^History/ }).first();
const still = (page: Page) => page.waitForTimeout(1600);
type Scene = { name: string; count?: number; several?: boolean; draws?: boolean; path?: string; at: (keyof typeof widths | string)[]; does: (page: Page) => Promise<unknown> };
const enter = async (page: Page, isTouch = false) => { await still(page); const isCoarse = isTouch && (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)); await (isCoarse ? page.locator('[data-history]').tap() : page.locator('[data-history]').click()); await page.getByRole('listbox').waitFor(); await still(page); };
const scenes: Scene[] = [
	{ name: 'open', several: true, at: ['desktop', 'narrow', 'wide'], does: (page) => enter(page) },
	{ name: 'back', several: true, at: ['desktop', 'narrow'], does: async (page) => { await enter(page); for (let n = 0; n < 3; n++) await page.keyboard.press('ArrowLeft'); await still(page); } },
	{ name: 'between', several: true, at: ['desktop'], does: async (page) => { await enter(page); await page.getByRole('listbox').hover(); await page.mouse.wheel(0, -72); await page.waitForTimeout(60); } },
	{ name: 'single', at: ['desktop'], does: (page) => enter(page) },
	{ name: 'one', count: 1, at: ['desktop'], does: (page) => enter(page) },
	{ name: 'two', count: 2, at: ['desktop'], does: (page) => enter(page) },
	{ name: 'forty', count: 40, at: ['desktop'], does: (page) => enter(page) },
	{ name: 'phone-size', several: true, at: ['desktop'], does: async (page) => { await page.getByRole('button', { name: /^Size: / }).click(); await page.getByRole('menuitemradio', { name: 'Phone' }).click(); await enter(page); await page.keyboard.press('ArrowLeft'); await still(page); } },
	{ name: 'desktop-size', several: true, at: ['desktop'], does: async (page) => { await page.getByRole('button', { name: /^Size: / }).click(); await page.getByRole('menuitemradio', { name: 'Desktop' }).click(); await enter(page); } },
	{ name: 'bare', several: true, draws: false, at: ['desktop'], does: async (page) => { await enter(page); await still(page); } },
	{ name: 'browser', several: true, path: '/open/order', at: ['desktop', 'wide', 'tablet'], does: (page) => enter(page) },
	{ name: 'phone-open', several: true, path: '/open/order', at: ['phone', 'small', 'slim'], does: (page) => enter(page, true) },
	{ name: 'phone-single', path: '/open/order', at: ['phone'], does: async (page) => { await enter(page, true); await page.getByRole('button', { name: 'Back a step' }).click(); await page.getByRole('button', { name: 'Back a step' }).click(); await still(page); } },
	{ name: 'opened', several: true, at: ['desktop'], does: async (page) => { await enter(page); await page.keyboard.press('ArrowLeft'); await still(page); await page.keyboard.press('Enter'); await still(page); } },
];
const jobs = scenes.filter(({ name }) => !process.env.ONLY || process.env.ONLY.split(',').includes(name)).flatMap(({ name, count = 7, several, draws = true, path = '/', at, does }) => at.flatMap((width) => (['light', 'dark'] as const).map((colorScheme) => async () => {
	const app = await serve({ count, several }, { draws });
	const page = await open(app as never, path, { ...(widths[width] as BrowserContextOptions), deviceScaleFactor: 2, colorScheme });
	page.on('pageerror', (error) => console.log(`WRONG ${name} ${width}: ${error.message}`));
	page.on('console', (message) => message.type() === 'error' && console.log(`      ${name} ${width}: ${message.text().slice(0, 200)}`));
	if (several) { await page.keyboard.press('Escape'); await page.getByRole('tab', { name: /^Version B\b/ }).or(page.getByRole('tab', { name: /^B\b/ })).first().click().catch((error) => console.log(`WRONG no B: ${error.message.split('\n')[0]}`)); }
	await does(page).catch((error) => console.log(`WRONG ${name} ${width} ${colorScheme}: ${(error as Error).message.split('\n').slice(0, 3).join(' ')}`));
	await page.screenshot({ path: join(out, `${name}-${width}-${colorScheme}.png`) });
	console.log(`${name} ${width} ${colorScheme}: ${app.drawn.length} drawn, ${app.drawn.map(({ ms }) => ms).join(' ')} ms`);
	await page.context().close(); await app.stop();
})));
await all(jobs, 3); await quit();
