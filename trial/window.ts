// The app itself, with no window on the screen: the pictures an agent gets of a drawing, and of a box that's drawn on.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';
import { _electron } from '@playwright/test';
import { button, fill, out, settled } from './app.ts';
let wrong = 0; const say = (is: unknown, what: string) => { if (!is) wrong++; console.log(`${is ? 'ok   ' : 'WRONG'} ${what}`); };
const data = join(out, 'data-window'); mkdirSync(data, { recursive: true }); fill(data, 'one');
const env = { ...process.env, ARTIFACTS_DATA: data, ARTIFACTS_HEADLESS: '1', TRIAL_HEARD: `${data}.heard`, PATH: [resolve('trial/bin'), process.env.PATH].join(delimiter) } as Record<string, string>;
const app = await _electron.launch({ args: ['.', '--no-sandbox'], env }); const page = await app.firstWindow(); await page.waitForURL(/127/); await settled(page); await page.waitForTimeout(500);
const field = page.getByRole('textbox', { name: 'Your comment' }); const pictures = () => { const folder = join(data, 'prototypes/order/pictures'); return existsSync(folder) ? readdirSync(folder) : []; };
const wave = (x: number, y: number) => Array.from({ length: 16 }, (_, at) => ({ x: x - 45 + at * 6, y: y + Math.sin(at) * 12 }));
const draw = async (x: number, y: number) => { const [first, ...rest] = wave(x, y); if (!first) return; await page.keyboard.down('Alt'); await page.mouse.move(first.x, first.y); await page.mouse.down(); for (const one of rest) await page.mouse.move(one.x, one.y); await page.mouse.up(); await page.keyboard.up('Alt'); };
// By the frame itself: positions in it come out shifted here.
const its = page.locator('iframe:not([inert])'); const spotAt = async (across: number, down: number) => { const box = await its.boundingBox(); if (!box) throw new Error('No prototype'); return { x: box.x + box.width * across, y: box.y + box.height * down }; };
await page.waitForTimeout(1500); const told = page.getByRole('button', { name: 'OK', exact: true }); if (await told.count()) await told.click(); const change = await spotAt(0.82, 0.045); const pay = await spotAt(0.8, 0.95);
await draw(change.x, change.y); await field.waitFor(); await page.waitForTimeout(500); await page.screenshot({ path: join(out, 'drawn.png') }); await button(page, 'Add comment (Enter)').click(); await field.waitFor({ state: 'detached' });
await page.mouse.click(pay.x, pay.y); await field.waitFor(); await draw(pay.x - 130, pay.y - 80); await page.waitForTimeout(500); await field.fill('Move it up here'); await page.screenshot({ path: join(out, 'both.png') }); await page.keyboard.press('Enter');
for (let at = 0; at < 100 && pictures().length < 2; at++) await page.waitForTimeout(100);
say(pictures().length === 2, `two pictures were taken: ${pictures().join(', ')}`); await cp(join(data, 'prototypes/order/pictures'), join(out, 'pictures'), { recursive: true }).catch(() => undefined);
say((await button(page, 'Comment').getAttribute('aria-pressed')) === 'true', 'the button is there'); await page.screenshot({ path: join(out, 'window.png') }); await app.close(); process.exit(wrong ? 1 : 0);
