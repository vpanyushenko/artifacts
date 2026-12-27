// The row and the box a comment is written in, before and after, light and dark.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, button, choice, type Kind, middle, open, openB, out, quit, type Running, widths } from './app.ts';
import { filled, saw } from './more.ts';
mkdirSync(join(out, 'shots'), { recursive: true });
const isBefore = process.env.SIDE === 'before'; const code = isBefore ? '../before' : '.'; const wrong: string[] = [];
const field = (page: Page) => page.getByRole('textbox', { name: 'Your comment' });
const long = 'Is this the correct stepper component?';
const many = 'Is this the correct stepper component? Ours has a border and round ends. The minus goes gray at one, and the number between them is 16 px. On the menu page it is the small one, and here it should be the large one, as on the bag. Can the total follow it as it changes, with no jump?';
const wave = ({ x, y }: { x: number; y: number }, wide = 110) => Array.from({ length: 24 }, (_, at) => { const turn = Math.PI + (at / 22) * Math.PI * 2; return { x: x + Math.cos(turn) * (wide / 2), y: y + Math.sin(turn) * 30 }; });
const draw = async (page: Page, at: { x: number; y: number }) => { if (isBefore) await choice(page, 'Draw').click(); const [first, ...rest] = wave(at); if (!first) return; if (!isBefore) await page.keyboard.down('Alt'); await page.mouse.move(first.x, first.y); await page.mouse.down(); for (const { x, y } of rest) await page.mouse.move(x, y); await page.mouse.up(); if (!isBefore) await page.keyboard.up('Alt'); await field(page).waitFor(); };
const finger = async (page: Page, at: { x: number; y: number }) => { if (isBefore) await choice(page, 'Draw').tap(); const tool = await page.context().newCDPSession(page); const [first, ...rest] = wave(at); if (!first) return; await tool.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first] }); for (const one of rest) await tool.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [one] }); await tool.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await field(page).waitFor(); };
const write = async (page: Page, words: string) => { const { x, y } = await middle(page, '#change'); await page.mouse.click(x, y); await field(page).fill(words); };
type Scene = { kinds: Kind[]; at: string[]; path?: string; needs?: 'after'; does?: (page: Page) => Promise<unknown> };
const row = ['desktop', 'narrow']; const scenes: Record<string, Scene> = {
	row: { kinds: ['one', 'three'], at: [...row, 'wide'] },
	browser: { kinds: ['one', 'three'], at: ['desktop', 'tablet', 'phone', 'small'], path: '/open/order' },
	'one-line': { kinds: ['three'], at: row, does: (page) => write(page, long) },
	'two-lines': { kinds: ['three'], at: row, does: (page) => write(page, 'Is this the correct stepper component? Ours has a border and round ends') },
	drawing: { kinds: ['three'], at: row, does: async (page) => { await draw(page, await middle(page, '#change')); await field(page).fill(long); } },
	'by-finger': { kinds: ['three'], at: ['tablet', 'phone', 'small'], path: '/open/order', does: async (page) => { await finger(page, await middle(page, '#change')); } },
	'many-lines': { kinds: ['three'], at: row, does: (page) => write(page, many) },
	'many-by-touch': { kinds: ['three'], at: ['phone'], path: '/open/order', does: async (page) => { const { x, y } = await middle(page, '#change'); await page.touchscreen.tap(x, y); await field(page).fill(many); } },
	'two-by-touch': { kinds: ['three'], at: ['phone', 'tablet'], path: '/open/order', does: async (page) => { const { x, y } = await middle(page, '#change'); await page.touchscreen.tap(x, y); await field(page).fill('Is this the correct stepper component? Ours has a border and round ends on every page'); } },
	size: { kinds: ['one'], at: ['desktop'], needs: 'after', does: (page) => button(page, /^Size: /).click() },
	tip: { kinds: ['one'], at: ['desktop'], needs: 'after', does: async (page) => { await page.locator('[data-commenting]').hover(); await page.waitForTimeout(900); } },
	off: { kinds: ['one'], at: ['desktop'], does: (page) => (isBefore ? choice(page, 'Use').click() : page.locator('[data-commenting]').click()) },
	list: { kinds: ['three'], at: ['desktop'], does: async (page) => { await write(page, 'Rounder'); await page.waitForTimeout(500); await button(page, /^All comments/).click(); } },
};
const servers = new Map<string, Running>(); for (const kind of ['one', 'three'] as Kind[]) servers.set(kind, await filled(kind, kind === 'one' ? {} : { A: 2, B: 3 }, { code }));
await all(Object.entries(scenes).filter(([, { needs }]) => !(isBefore && needs)).flatMap(([name, { kinds, at, path, does }]) => kinds.flatMap((kind) => at.flatMap((size) => (['light', 'dark'] as const).map((colorScheme) => async () => {
	const own = Boolean(does); const app = own ? await filled(kind, kind === 'one' ? {} : { A: 2, B: 3 }, { code }) : servers.get(kind); if (!app) return; const shot = `${name}-${kind}-${size}-${colorScheme}`; const page = await open(app, path ?? '/', { ...widths[size], colorScheme, deviceScaleFactor: 2, reducedMotion: 'reduce' }); page.on('pageerror', (error) => wrong.push(`${shot}: ${error.message}`));
	try { if (kind !== 'one') { await openB(page); await page.waitForTimeout(400); } await saw(page, { A: 2, B: 3, C: 1 }); await does?.(page); await page.waitForTimeout(700); if (name !== 'tip') await page.mouse.move(3, 500); } catch (error) { wrong.push(`${shot}: ${(error as Error).message.split('\n')[0]}`); }
	const box = await page.locator('.markup section').first().boundingBox().catch(() => null); const at2 = await page.locator('.tools').boundingBox(); console.log(`${shot}: row ${JSON.stringify(at2)}${box ? `, box ${JSON.stringify(box)}` : ''}`);
	await page.screenshot({ path: join(out, 'shots', `${shot}.png`) }); await page.context().close(); if (own) await app.stop();
})))), 6);
console.log(wrong.length ? `Went wrong:\n${wrong.join('\n')}` : 'Every scene showed.'); process.exitCode = wrong.length ? 1 : 0; await quit();
