// Pictures of comments that wait, before and after, light and dark, at each size.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, button, middle, open, out, quit, run, widths } from './app.ts';

mkdirSync(join(out, 'shots'), { recursive: true });
const isBefore = process.env.SIDE === 'before'; const code = isBefore ? '../before' : '.';
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const isTouch = (page: Page) => page.evaluate(() => matchMedia('(pointer: coarse)').matches);
const field = (page: Page) => page.getByRole('textbox', { name: 'Your comment' });
const comment = async (page: Page, words: string, selector: string) => { const { x, y } = await middle(page, selector); await ((await isTouch(page)) ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)); await field(page).fill(words); await page.keyboard.press('Enter'); await field(page).waitFor({ state: 'detached' }); };
const send = async (page: Page) => { if (isBefore) { const one = button(page, /^Send \d/); await ((await isTouch(page)) ? one.tap() : one.click()); } };
const places = { app: ['/', 'desktop'], narrow: ['/', 'narrow'], browser: ['/open/order', 'desktop'], tablet: ['/open/order', 'tablet'], phone: ['/open/order', 'phone'], small: ['/open/order', 'small'] } as const;
const still = async (page: Page, name: string) => { await page.mouse.move(2, 2); await sleep(500); await page.screenshot({ path: join(out, 'shots', `${name}.png`) }); };
const states: Record<string, (page: Page, app: Awaited<ReturnType<typeof run>>, name: string) => Promise<unknown>> = {
	async waiting(page, _, name) { await comment(page, 'Show the total on this button', '#pay'); await comment(page, 'Say when it’s ready', '#change'); await sleep(3000); await still(page, name); const list = button(page, /^All comments/); await ((await isTouch(page)) ? list.tap() : list.click()); await still(page, `${name}-list`); },
	async collecting(page, app, name) { await comment(page, 'Make this darker, very slowly', '#pay'); await sleep(400); await send(page); while (!app.heard().length) await sleep(100); await comment(page, 'Say when it’s ready', '#change'); await sleep(900); await still(page, name); },
	async not(page, app, name) { writeFileSync(`${app.log}.${isBefore ? 'fails' : 'signedout'}`, ''); await comment(page, 'Show the total on this button', '#pay'); await sleep(400); await send(page); await sleep(isBefore ? 3500 : 12_500); await still(page, name); },
	...(isBefore ? {} : { async first(page: Page, _: unknown, name: string) { await comment(page, 'Show the total on this button', '#pay'); await sleep(900); await still(page, name); } }),
};
let wrong = 0;
await all(Object.entries(states).flatMap(([state, does]) => Object.entries(places).flatMap(([place, [path, size]]) => (['light', 'dark'] as const).map((colorScheme) => async () => {
	const app = await run('one', { code, bare: true, told: state !== 'first' }); const page = await open(app, path, { ...widths[size], colorScheme, deviceScaleFactor: 2 }); const name = `${state}-${place}-${colorScheme}`;
	try { await does(page, app, name); console.log(`ok    ${name}`); } catch (error) { wrong += 1; console.log(`WRONG ${name}\n      ${(error as Error).message.split('\n').slice(0, 4).join('\n      ')}`); await page.screenshot({ path: join(out, 'shots', `wrong-${name}.png`) }).catch(() => undefined); }
	await page.context().close(); await app.stop();
}))), 6);
process.exitCode = wrong ? 1 : 0; await quit();
