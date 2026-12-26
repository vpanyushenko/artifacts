// The app itself, with no window on the screen: the pictures an agent gets of a drawing, and of a box that's drawn on.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';
import { _electron } from '@playwright/test';
import { button, fill, middle, out, settled } from './app.ts';
let wrong = 0; const say = (is: unknown, what: string) => { if (!is) wrong++; console.log(`${is ? 'ok   ' : 'WRONG'} ${what}`); };
const data = join(out, 'data-window'); mkdirSync(data, { recursive: true }); fill(data, 'one');
const env = { ...process.env, ARTIFACTS_DATA: data, ARTIFACTS_HEADLESS: '1', TRIAL_HEARD: `${data}.heard`, PATH: [resolve('trial/bin'), process.env.PATH].join(delimiter) } as Record<string, string>;
const app = await _electron.launch({ args: ['.', '--no-sandbox'], env }); const page = await app.firstWindow(); await page.waitForURL(/127/); await settled(page); await page.waitForTimeout(500);
const field = page.getByRole('textbox', { name: 'Your comment' }); const pictures = () => { const folder = join(data, 'prototypes/order/pictures'); return existsSync(folder) ? readdirSync(folder) : []; };
const wave = (x: number, y: number) => Array.from({ length: 16 }, (_, at) => ({ x: x - 45 + at * 6, y: y + Math.sin(at) * 12 }));
const draw = async (x: number, y: number) => { const [first, ...rest] = wave(x, y); if (!first) return; await page.keyboard.down('Alt'); await page.mouse.move(first.x, first.y); await page.mouse.down(); for (const one of rest) await page.mouse.move(one.x, one.y); await page.mouse.up(); await page.keyboard.up('Alt'); };
const change = await middle(page, '#change'); const pay = await middle(page, '#pay');
await page.waitForTimeout(1500); Object.assign(change, await middle(page, '#change')); Object.assign(pay, await middle(page, '#pay')); await page.screenshot({ path: join(out, 'before.png') }); await draw(change.x, change.y); await page.waitForTimeout(800); await page.screenshot({ path: join(out, 'after.png') }); await field.waitFor({ timeout: 5000 }); console.log(`the keyboard is on ${await page.evaluate(() => `${document.activeElement?.getAttribute('aria-label')} ${document.hasFocus()} ${document.visibilityState}`)}`); await page.waitForTimeout(300); await button(page, 'Add comment (Enter)').click(); await field.waitFor({ state: 'detached' });
await page.mouse.click(pay.x, pay.y); await field.waitFor(); await draw(pay.x - 130, pay.y - 80); await page.waitForTimeout(300); await field.fill('Move it up here'); await page.keyboard.press('Enter');
for (let at = 0; at < 100 && pictures().length < 2; at++) await page.waitForTimeout(100);
say(pictures().length === 2, `two pictures were taken: ${pictures().join(', ')}`); await cp(join(data, 'prototypes/order/pictures'), join(out, 'pictures'), { recursive: true }).catch(() => undefined);
say((await button(page, 'Comment').getAttribute('aria-pressed')) === 'true', 'the button is there'); await page.screenshot({ path: join(out, 'window.png') }); await app.close(); process.exit(wrong ? 1 : 0);
