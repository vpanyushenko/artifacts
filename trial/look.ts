// The toolbar with one, three and more versions than fit, and what goes with it, before and after, light and dark.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, button, letter, openB, middle, open, out, quit, row, type Running, widths } from './app.ts';
import { filled, saw } from './more.ts';

mkdirSync(join(out, 'shots'), { recursive: true });
const isBefore = process.env.SIDE === 'before'; const code = isBefore ? '../before' : '.';
const past = (page: Page) => button(page, /^History/);
const press = async (page: Page, what: ReturnType<typeof past>) => ((await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) ? what.tap() : what.click());
const tell = async (page: Page, words: string) => { const { x, y } = await middle(page, '#pay'); const isTouch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches); await (isTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)); await page.getByRole('textbox', { name: 'Your comment' }).fill(words); await page.keyboard.press('Enter'); await page.waitForTimeout(400); await press(page, button(page, /^Send/)); await page.waitForTimeout(4500); };
type Place = 'app' | 'browser' | 'narrow' | 'tablet' | 'phone' | 'small' | 'pane' | 'slim';
const places: Record<Place, { path: string; size: string; pulled?: boolean; clip?: { x: number; y: number; width: number; height: number } }> = {
	pane: { path: '/', size: 'narrow', pulled: true, clip: { x: 0, y: 0, width: 720, height: 220 } }, slim: { path: '/open/order', size: 'slim', clip: { x: 0, y: 600, width: 500, height: 200 } },
	app: { path: '/', size: 'desktop', clip: { x: 500, y: 0, width: 780, height: 220 } },
	browser: { path: '/open/order', size: 'desktop', clip: { x: 0, y: 0, width: 1280, height: 200 } },
	narrow: { path: '/', size: 'narrow', clip: { x: 0, y: 0, width: 720, height: 220 } },
	tablet: { path: '/open/order', size: 'tablet', clip: { x: 0, y: 0, width: 820, height: 240 } },
	phone: { path: '/open/order', size: 'phone' }, small: { path: '/open/order', size: 'small' },
};
type Scene = { kind: 'one' | 'three' | 'many'; steps?: Record<string, number>; seen?: Record<string, number>; at: Place[]; own?: boolean; whole?: boolean; does?: (page: Page, app: Running) => Promise<unknown> };
const many = { kind: 'many' as const, steps: { A: 2, B: 3, D: 4, F: 2 }, seen: { A: 2, B: 3, C: 1, D: 3, E: 1, F: 1, G: 1 } };
const three = { kind: 'three' as const, steps: { A: 2, B: 3 }, seen: { A: 1, B: 3, C: 1 } };
const scenes: Record<string, Scene> = {
	one: { kind: 'one', at: ['app', 'browser', 'narrow', 'tablet', 'small'] },
	three: { ...three, at: ['app', 'browser', 'narrow', 'tablet', 'small', 'phone', 'pane', 'slim'] },
	many: { ...many, at: ['app', 'browser', 'narrow', 'tablet', 'small', 'pane'] },
	still: { ...many, seen: { A: 9, B: 9, C: 9, D: 9, E: 9, F: 9, G: 9 }, at: ['app', 'narrow', 'tablet', 'pane'] }, 'still-three': { ...three, seen: { A: 9, B: 9, C: 9 }, at: ['pane'] },
	'still-first': { ...many, seen: { A: 9, B: 9, C: 9, D: 9, E: 9, F: 9, G: 9 }, at: ['app', 'narrow', 'tablet', 'pane'], does: async (page) => { if (process.env.SIDE === 'before') { if (await letter(page, 'C').count()) return press(page, letter(page, 'C')); await press(page, button(page, /^More versions/)); return press(page, page.getByRole('menuitem', { name: /^C/ }).first()); } await press(page, button(page, /^Version: /)); await press(page, row(page, /^C/)); } },
	twelve: { kind: 'three', steps: { A: 2, B: 12, C: 11 }, seen: { A: 2, B: 12, C: 10 }, at: ['app', 'browser', 'small', 'phone', 'pane', 'slim'] },
	history: { ...three, at: ['app', 'browser', 'tablet', 'small'], whole: true, does: (page) => press(page, past(page)) }, 'history-one': { kind: 'one', at: ['app'], whole: true, does: (page) => press(page, past(page)) },
	rest: { ...many, seen: { ...many.seen, F: 2 }, at: process.env.SIDE === 'before' ? ['narrow', 'small'] : ['app', 'browser', 'narrow', 'tablet', 'small'], whole: true, does: (page) => press(page, button(page, /^(More versions|Version: )/)) },
	older: { ...three, at: ['app'], whole: true, does: async (page) => { await press(page, past(page)); await press(page, row(page, /^v2/)); } },
	worked: { kind: 'three', at: ['small', 'browser'], own: true, whole: true, does: async (page) => { await press(page, letter(page, 'B')); await tell(page, 'Make the prices bigger in all three'); } },
	'left-as-it-was': { kind: 'three', at: ['small', 'browser'], own: true, whole: true, does: (page) => tell(page, 'Make the prices bigger in all three, C has none') },
};
const only = process.env.GROUP?.split(','); const wrong: string[] = [];
const picked = Object.entries(scenes).filter(([name]) => !only || only.includes(name));
const servers = new Map(await Promise.all(picked.filter(([, { own }]) => !own).map(async ([name, { kind, steps }]) => [name, await filled(kind, steps, { code })] as const)));
await all(picked.flatMap(([name, { kind, steps, seen, at, own, whole, does }]) => at.flatMap((place) => (['light', 'dark'] as const).map((colorScheme) => async () => {
	const shot = `${name}-${place}-${colorScheme}`; const app = own ? await filled(kind, steps, { code }) : servers.get(name); if (!app) return;
	const { path, size, clip, pulled } = places[place]; if (process.env.AT && !process.env.AT.split(',').includes(place)) return;
	const page = await open(app, path, { ...widths[size], colorScheme, deviceScaleFactor: 2, reducedMotion: 'reduce' });
	page.on('pageerror', (error) => wrong.push(`${shot}: ${error.message}`));
	try {
		if (seen && kind !== 'one') { await openB(page); await page.waitForTimeout(500); await saw(page, seen); await page.reload(); }
		if (kind !== 'one' && !seen) { await openB(page); }
		if (pulled) { await page.locator('hr[tabindex]').focus(); await page.keyboard.press('End'); await page.locator('hr[tabindex]').evaluate((node) => (node as HTMLElement).blur()); }
		await page.waitForTimeout(600); await does?.(page, app); await page.waitForTimeout(700); await page.mouse.move(2, 400);
		if (process.env.WAITS) await page.waitForTimeout(300);
	} catch (error) { wrong.push(`${shot}: ${(error as Error).message.split('\n')[0]}`); }
	await page.screenshot({ path: join(out, 'shots', `${shot}.png`), ...(clip && !whole && { clip }) });
	await page.context().close(); if (own) await app.stop();
}))), 5);
console.log(wrong.length ? `Went wrong:\n${wrong.join('\n')}` : 'Every scene showed.'); process.exitCode = wrong.length ? 1 : 0; await quit();
