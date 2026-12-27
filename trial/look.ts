// Pictures before and after, light and dark: the size menu, beside the chat, in a browser, and drawing while zoomed in.
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, drag, middle, open, out, quit, run } from './app.ts';
const pinch = async (page: Page, dy: number, times: number) => { await page.keyboard.down('Control'); for (let at = 0; at < times; at++) { await page.mouse.wheel(0, dy); await page.waitForTimeout(20); } await page.keyboard.up('Control'); await page.waitForTimeout(200); };
const does: Record<string, { path: string; ready: (page: Page) => Promise<unknown> }> = {
	menu: { path: '/', ready: async (page) => { await page.getByRole('button', { name: /^Size: / }).click(); await page.getByRole('menuitemradio').first().waitFor(); } },
	browser: { path: '/open/order', ready: async () => undefined },
	drawing: { path: '/', ready: async (page) => { const at = await middle(page, '#change'); await page.mouse.move(at.x, at.y); await pinch(page, -20, 3); const now = await middle(page, '#change'); await drag(page, Array.from({ length: 26 }, (_, n) => ({ x: now.x + Math.cos(n / 4) * 44, y: now.y + Math.sin(n / 4) * 26 })), true); await page.getByRole('textbox', { name: 'Your comment' }).waitFor(); await page.waitForTimeout(300); await page.keyboard.type('Say when it’s ready here'); } },
};
const jobs = Object.entries(does).filter(([name]) => name.includes(process.env.ONLY ?? '')).flatMap(([name, { path, ready }]) => (['before', 'after'] as const).flatMap((side) => (['light', 'dark'] as const).flatMap((colorScheme) => [1280, 720].map((width) => async () => {
	const app = await run('one', { code: side === 'before' ? '../before' : '.' }); const page = await open(app, path, { viewport: { width, height: 800 }, deviceScaleFactor: 2, colorScheme });
	await ready(page).catch((error) => console.log(`WRONG ${name} ${side} ${width}: ${(error as Error).message.split('\n')[0]}`)); await page.waitForTimeout(500); await page.screenshot({ path: join(out, `${name}-${colorScheme}-${side}-${width}.png`) }); console.log(`${name} ${colorScheme} ${side} ${width}`); await page.context().close(); await app.stop();
}))));
await all(jobs, 4); await quit();
