// The toolbar with one, three and too many versions, and what goes with it, light and dark.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, button, fill, type Kind, letter, open, out, quit, row, type Running, run, widths } from './app.ts';
mkdirSync(join(out, 'shots'), { recursive: true }); mkdirSync(join(out, 'try'), { recursive: true }); fill(join(out, 'try'), 'three');
const past = (page: Page) => button(page, /^History/);
const b = async (page: Page) => { await letter(page, 'B').click(); await page.waitForTimeout(500); };
type Scene = { kind: Kind; path?: string; at: string[]; own?: boolean; does?: (page: Page, app: Running) => Promise<unknown> };
const isBefore = process.env.SIDE === 'before'; const isRound = process.env.SIDE === 'round'; const code = isBefore || isRound ? '../before' : '.';
const today: Record<string, Scene> = {
	bar: { kind: 'old', at: ['desktop', 'narrow'] }, 'bar-menu': { kind: 'old', at: ['desktop'], does: (page) => (isBefore ? button(page, /^Version/) : past(page)).click() },
	'bar-older': { kind: 'old', at: ['desktop'], does: async (page) => { await (isBefore ? button(page, /^Version/) : past(page)).click(); await row(page, isBefore ? /^Version 2/ : /^v2/).click(); } },
	'bar-browser-menu': { kind: 'old', path: '/open/order', at: ['phone'], does: (page) => (isBefore ? button(page, /Riverside Coffee/) : past(page)).tap() },
	'bar-browser-older': { kind: 'old', path: '/open/order?version=2', at: ['phone'] },
	'bar-browser': { kind: 'old', path: '/open/order', at: ['desktop', 'tablet', 'phone'] },
};
const scenes: Record<string, Scene> = isBefore ? today : { ...today,
	one: { kind: 'one', at: ['desktop', 'narrow'] }, three: { kind: 'three', at: ['desktop', 'wide', 'narrow'], does: b }, many: { kind: 'many', at: ['desktop', 'between', 'narrow'], does: b },
	'many-menu': { kind: 'many', at: ['narrow'], does: async (page) => { await b(page); await button(page, /^More versions/).click(); } },
	history: { kind: 'three', at: ['desktop', 'narrow'], does: async (page) => { await b(page); await past(page).click(); } },
	older: { kind: 'three', at: ['desktop'], does: async (page) => { await b(page); await past(page).click(); await row(page, /^v2/).click(); } },
	removed: { kind: 'three', at: ['desktop'], does: async (page) => { await b(page); await past(page).click(); await page.getByRole('menuitem', { name: 'Remove B' }).click(); } },
	'browser-one': { kind: 'one', path: '/open/order', at: ['desktop', 'phone'] },
	'browser-three': { kind: 'three', path: '/open/order?version=B', at: ['desktop', 'tablet', 'phone', 'small'] },
	'browser-many': { kind: 'many', path: '/open/order?version=B', at: ['desktop', 'tablet', 'phone', 'small'] },
	'browser-history': { kind: 'three', path: '/open/order?version=B', at: ['phone'], does: (page) => past(page).tap() },
	'browser-many-menu': { kind: 'many', path: '/open/order?version=B', at: ['phone'], does: (page) => button(page, /^More versions/).tap() },
	'one-left': { kind: 'three', at: ['desktop'], own: true, does: async (page) => { for (const one of ['C', 'B']) { await letter(page, one).click(); await past(page).click(); await page.getByRole('menuitem', { name: `Remove ${one}` }).click(); await page.waitForTimeout(600); } await page.waitForTimeout(10_500); } },
	aside: { kind: 'three', at: ['desktop'], own: true, does: async (page) => { const box = page.getByRole('textbox', { name: /^Message to/ }); const ask = async (words: string) => { await box.fill(words); await page.keyboard.press('Enter'); }; await ask('Very slowly, make the photo smaller. very slowly'); await button(page, 'Stop').waitFor(); await letter(page, 'C').click(); await ask('Make the map taller'); await page.getByText('Waits its turn, for C.').waitFor(); await past(page).click(); await page.getByRole('menuitem', { name: 'Remove C' }).click(); await page.waitForTimeout(500); await letter(page, 'A').click(); await ask('Round the corners too'); await page.waitForTimeout(14_000); } },
	closed: { kind: 'three', path: '/open/order?version=B', at: ['desktop', 'phone'], own: true, does: async (page, app) => { await page.waitForTimeout(1200); await app.stop(); await page.waitForTimeout(2500); await letter(page, 'C').click(); await page.waitForTimeout(600); } },
	'browser-older': { kind: 'three', path: '/open/order?version=B&step=2', at: ['phone'] },
	making: { kind: 'empty', at: ['desktop'], does: async (page) => { await page.getByRole('textbox', { name: /^Message to/ }).fill('Make an order page for Riverside Coffee, slowly. Show me three versions.'); await page.keyboard.press('Enter'); await letter(page, 'B').waitFor({ timeout: 15_000 }); await page.waitForTimeout(1900); } },
};
const servers = new Map<Kind, Awaited<ReturnType<typeof run>>>();
for (const kind of isRound ? [] : isBefore ? (['old'] as const) :(['old', 'one', 'three', 'many'] as const)) servers.set(kind, await run(kind, { code }));
const wrong: string[] = [];
await all(Object.entries(scenes).filter(([name]) => !isRound || ['one-left', 'aside', 'closed'].includes(name)).flatMap(([name, { kind, path = '/', at, does }]) => at.flatMap((width) => (['light', 'dark'] as const).map((colorScheme) => async () => {
	const own = name === 'removed' || name === 'making' || scenes[name]?.own; const app = own ? await run(kind, { code }) : servers.get(kind); if (!app) return;
	const page = await open(app, path, { ...widths[width], colorScheme, deviceScaleFactor: 2, reducedMotion: 'reduce' }); const shot = `${name}-${width}-${colorScheme}`;
	page.on('pageerror', (error) => wrong.push(`${shot}: ${error.message}`));
	try { await page.waitForTimeout(500); await does?.(page, app); await page.waitForTimeout(700); } catch (error) { wrong.push(`${shot}: ${(error as Error).message.split('\n')[0]}`); }
	await page.screenshot({ path: join(out, 'shots', `${shot}.png`) }); await page.context().close(); if (own) await app.stop();
}))), 5);
console.log(wrong.length ? `Went wrong:\n${wrong.join('\n')}` : 'Every scene showed.'); process.exitCode = wrong.length ? 1 : 0; await quit();
