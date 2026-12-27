// Pictures before and after, light and dark: History beside the chat, in a browser and on a phone.
import { join } from 'node:path';
import type { BrowserContextOptions, Page } from '@playwright/test';
import { all, open, openB, out, quit, widths } from './app.ts';
import { serve } from './steps.ts';
const still = (page: Page) => page.waitForTimeout(1700);
type Scene = { path: string; count?: number; several?: boolean; at: Record<number, BrowserContextOptions>; sides?: ('before' | 'after')[]; then?: (page: Page) => Promise<unknown> };
const isAfter = (side: string) => side === 'after';
const back = (times: number) => async (page: Page) => { for (let n = 0; n < times; n++) { await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(120); } await page.mouse.click(4, 4).catch(() => undefined); };
const pick = async (page: Page, name: string) => { await page.getByRole('button', { name: /^Size: / }).click(); await page.getByRole('menuitemradio', { name }).click(); await page.waitForTimeout(400); };
const scenes: Record<string, Scene> = {
	history: { path: '/', several: true, at: { 1280: widths.desktop!, 720: widths.narrow! } },
	browser: { path: '/open/order', several: true, at: { 1680: widths.wide! } },
	phone: { path: '/open/order', several: true, at: { 390: widths.phone!, 360: widths.small! } },
	sideways: { path: '/open/order', at: { 844: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } } },
	tablet: { path: '/open/order', several: true, at: { 820: widths.tablet! }, sides: ['after'] },
	single: { path: '/', at: { 1280: widths.desktop! } },
	forty: { path: '/', count: 40, at: { 1280: widths.desktop! }, sides: ['after'], then: back(3) },
	one: { path: '/', count: 1, at: { 1280: widths.desktop! }, sides: ['after'] },
	size: { path: '/', several: true, at: { 1280: widths.desktop! }, sides: ['after'] },
	moving: { path: '/', several: true, at: { 1280: widths.desktop! }, sides: ['after'], then: async (page) => { await page.getByRole('listbox').hover(); await page.mouse.wheel(0, -44); await page.waitForTimeout(70); } },
};
const jobs = Object.entries(scenes).filter(([name]) => !process.env.ONLY || process.env.ONLY.split(',').includes(name)).flatMap(([name, { path, count = 7, several = false, at, sides = ['before', 'after'], then }]) => sides.flatMap((side) => (['light', 'dark'] as const).flatMap((colorScheme) => Object.entries(at).map(([width, options]) => async () => {
	const app = await serve({ count, several }, { code: isAfter(side) ? '.' : '../before' }); const page = await open(app as never, path, { ...options, deviceScaleFactor: 2, colorScheme });
	try {
		if (several) { await openB(page); await still(page); }
		if (name === 'size') await pick(page, 'Phone');
		await page.waitForTimeout(2600); const isTouch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches); const button = isAfter(side) ? page.locator('[data-history]') : page.getByRole('button', { name: /^History/ }).first(); await (isTouch ? button.tap() : button.click());
		if (isAfter(side)) await page.getByRole('listbox').waitFor(); else await page.getByRole('menuitemradio').first().waitFor();
		if (!isTouch) await page.mouse.move(4, 4); await still(page); await then?.(page); if (name !== 'moving') await still(page);
	} catch (error) { console.log(`WRONG ${name} ${side} ${width}: ${(error as Error).message.split('\n').slice(0, 3).join(' ')}`); }
	await page.screenshot({ path: join(out, `${name}-${colorScheme}-${side}-${width}.png`) }); console.log(`${name} ${colorScheme} ${side} ${width}`); await page.context().close(); await app.stop();
}))));
await all(jobs, 3); await quit();
