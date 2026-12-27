// Pictures at 360 px, light and dark, of a page with buttons at its foot: before and after, closed and open, and each state after.
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, open, out, quit, widths } from './app.ts';
import { type Made, make, put } from './made.ts';
import type { Server } from './steps.ts';
const still = (page: Page, ms = 900) => page.waitForTimeout(ms);
type Scene = Partial<Made> & { side?: 'before' | 'after'; size?: string; path?: string; does?: (page: Page, app: Server) => Promise<unknown> };
const round = (page: Page) => page.locator('.place button');
const enter = async (page: Page) => { await round(page).tap(); await page.getByRole('dialog', { name: 'Tools' }).waitFor(); await still(page); };
const drag = async (page: Page, x: number, y: number) => { const at = (await round(page).boundingBox())!; const cdp = await page.context().newCDPSession(page); const touch = (type: string, touchPoints: object[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints } as never); const from = { x: at.x + 22, y: at.y + 22 }; await touch('touchStart', [from]); for (let n = 1; n < 11; n++) await touch('touchMove', [{ x: from.x + ((x - from.x) * n) / 10, y: from.y + ((y - from.y) * n) / 10 }]); await touch('touchEnd', []); await still(page); };
const quiet = async (page: Page) => { await enter(page); await page.locator('.panel').getByRole('button', { name: 'Comment', exact: true }).tap(); };
const cards = async (page: Page) => { await enter(page); await page.locator('.panel [data-history]').tap(); await still(page, 1500); };
const past: Record<string, Scene> = { 'cards-before': { side: 'before', does: cards }, 'cards-390-before': { side: 'before', size: 'phone', does: cards } };
const pairs: Record<string, Scene> = {
	'closed-before': { side: 'before' }, 'closed-after': {},
	'open-before': { side: 'before', does: async (page) => { await page.getByRole('button', { name: /^History/ }).first().tap(); await page.getByRole('menuitemradio').first().waitFor(); } }, 'open-after': { does: enter },
	'many-before': { side: 'before', versions: 26 }, 'many-after': { versions: 26, does: async (page) => { await enter(page); await page.locator('.panel [aria-haspopup="menu"]').tap(); } },
	'wide-before': { side: 'before', size: 'sideways' }, 'wide-after': { size: 'sideways', does: enter },
	'quiet-before': { side: 'before', comments: 0, does: (page) => page.locator('[data-commenting]').tap() }, 'quiet-after': { comments: 0, does: (page) => quiet(page) },
	'app-before': { side: 'before', size: 'slim', path: '/' }, 'app-after': { size: 'slim', path: '/' }, 'app-open': { size: 'slim', path: '/', does: async (page) => { await round(page).click(); } },
};
const states: Record<string, Scene> = {
	one: { versions: 1, steps: 40, path: '/open/order', does: enter }, 'one-closed': { versions: 1, steps: 3, path: '/open/order' }, 'one-quiet': { versions: 1, steps: 3, path: '/open/order', does: (page) => quiet(page) }, four: { versions: 4, does: enter },
	off: { comments: 0, does: async (page) => { await enter(page); await page.locator('.panel').getByRole('button', { name: 'Comment', exact: true }).tap(); } },
	older: { does: async (page) => { await enter(page); for (let n = 0; n < 2; n++) { await page.getByRole('button', { name: 'Back a step' }).tap(); await still(page); } } },
	fresh: { does: async (page, app) => { await still(page); put(app.data, 'C', 3); await page.locator('.place .bg-primary').waitFor(); } }, 'fresh-open': { does: async (page, app) => { await still(page); put(app.data, 'C', 3); await page.locator('.place .bg-primary').waitFor(); await enter(page); } },
	tucked: { does: (page) => drag(page, 359, 420) }, places: { does: async (page) => { await round(page).click({ button: 'right' }); } },
	'cut-quiet': { does: async (page, app) => { await quiet(page); await still(page); await app.stop(); await page.locator('.place .bg-amber-600').waitFor({ timeout: 15000 }); } }, cut: { does: async (page, app) => { await still(page); await app.stop(); await page.locator('.place .bg-amber-600').waitFor({ timeout: 15000 }); } }, 'cut-open': { does: async (page, app) => { await still(page); await app.stop(); await page.locator('.place .bg-amber-600').waitFor({ timeout: 15000 }); await enter(page); } },
	notice: { told: false, does: async (page) => { await drag(page, 330, 20); await page.touchscreen.tap(120, 150); await page.getByRole('textbox', { name: 'Your comment' }).fill('Make this bigger'); await page.getByRole('button', { name: /^Add comment/ }).tap(); await page.getByRole('button', { name: 'OK', exact: true }).waitFor(); } },
	writing: { does: async (page) => { await page.touchscreen.tap(120, 330); await page.getByRole('textbox', { name: 'Your comment' }).fill('Make this bigger'); } }, 'cards-390': { size: 'phone', does: (page) => cards(page) }, cards: { does: async (page) => { await enter(page); await page.locator('.panel [data-history]').tap(); await still(page, 1500); } },
	window: { size: 'slim', does: async (page) => { await round(page).click(); } },
};
const which = process.env.KIND === 'states' ? states : process.env.KIND === 'past' ? past : pairs; const sizes = { ...widths, sideways: { viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true } } as typeof widths;
await all(Object.entries(which).filter(([name]) => !process.env.ONLY || process.env.ONLY.split(',').includes(name)).flatMap(([name, { side = 'after', size = 'small', path = '/open/order?version=B', does, ...made }]) => (['light', 'dark'] as const).map((colorScheme) => async () => {
	const app = await make({ versions: 3, steps: 7, comments: 2, ...made }, { code: side === 'before' ? '../before' : '.', draws: name.startsWith('cards') }); const page = await open(app as never, path, { ...sizes[size], deviceScaleFactor: 2, colorScheme }); await still(page, 500);
	try { await does?.(page, app); await still(page); } catch (error) { console.log(`WRONG ${name} ${colorScheme}: ${(error as Error).message.split('\n').slice(0, 3).join(' ')}`); }
	await page.screenshot({ path: join(out, `${name}-${colorScheme}.png`) }); console.log(`${name} ${colorScheme}`); await page.context().close(); await app.stop();
})), 4);
await quit();
