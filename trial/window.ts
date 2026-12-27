// The app itself on a Mac, with no window on the screen: the pictures it takes, and what 40 steps' take on disk.
import { copyFileSync, mkdirSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron } from '@playwright/test';
import { out, settled } from './app.ts';
import { fill, lookOf, page as html } from './steps.ts';
let wrong = 0; const say = (is: unknown, what: string) => { if (!is) wrong++; console.log(`${is ? 'ok   ' : 'WRONG'} ${what}`); };
const data = join(out, 'data-window'); mkdirSync(data, { recursive: true }); fill(data, { count: 40 });
const start = async () => { const app = await _electron.launch({ args: ['--force-device-scale-factor=2', '.'], env: { ...process.env, ARTIFACTS_DATA: data, ARTIFACTS_HEADLESS: '1' } as Record<string, string> }); const page = await app.firstWindow(); await page.waitForURL(/127/); await settled(page); return { app, page }; };
let { app, page } = await start(); page.on('console', (one) => one.type() === 'error' && console.log(`      ${one.text().slice(0, 160)}`));
const folder = join(data, 'step-pictures/order'); const kept = () => { try { return readdirSync(folder); } catch { return []; } };
const until = async (what: string, is: () => unknown, most = 20_000) => { const began = Date.now(); while (Date.now() - began < most) { if (await is()) { say(true, `${what} (${Date.now() - began} ms)`); return; } await page.waitForTimeout(50); } say(false, what); };
await until('those nearest are gotten ahead', () => kept().length >= 5);
const front = async () => (await page.getByRole('option', { selected: true }).innerText()).split(',')[0]; const live = () => page.locator('.screen iframe:not([inert])').getAttribute('src');
await page.locator('[data-history]').click(); await page.getByRole('listbox').waitFor(); await page.waitForTimeout(900); await page.screenshot({ path: join(out, 'app-open.png') });
const began = Date.now(); for (let step = 39; step >= 1; step--) { await page.keyboard.press('ArrowLeft'); const now = Date.now(); while (kept().length < Math.min(40, 41 - step + 4) && Date.now() - now < 8000) await page.waitForTimeout(20); }
await until('all 40 have one', () => kept().length === 40); console.log(`      ${Math.round((Date.now() - began) / 39)} ms a step, each with its picture`);
const sizes = kept().map((one) => statSync(join(folder, one)).size); console.log(`      40 pictures: ${(sizes.reduce((a, b) => a + b, 0) / 1e6).toFixed(2)} MB, ${Math.round(Math.min(...sizes) / 1000)} to ${Math.round(Math.max(...sizes) / 1000)} KB each, as ${kept()[0]}`);
for (const step of [7, 40]) { const one = kept().find((name) => name.startsWith(`A${step}-`)); if (one) copyFileSync(join(folder, one), join(out, `picture-${step}.jpg`)); }
await page.keyboard.press('End'); await until('v40 is in front, itself', async () => (await front()) === 'v40' && /A40\?/.test((await live()) ?? '')); await page.keyboard.press('Escape'); await page.getByRole('listbox').waitFor({ state: 'detached' });
await page.setViewportSize({ width: 900, height: 640 }).catch(() => undefined); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(900, 640)); await page.waitForTimeout(3500); await until('another size is gotten ahead', () => kept().length >= 45); 
const put = (step: number) => { const file = join(data, 'prototypes/order/versions', `${step}.html`); writeFileSync(`${file}.part`, html(lookOf(step, 7).look)); renameSync(`${file}.part`, file); }; put(41); await until('a step that comes has its own by itself', () => kept().some((one) => one.startsWith('A41-')));
await page.evaluate(() => { (window as any).asked = []; new PerformanceObserver((all) => (window as any).asked.push(...all.getEntries().map((one) => one.name))).observe({ type: 'resource', buffered: true }); });
const inside = page.frameLocator('.screen iframe:not([inert])'); await inside.locator('html').evaluate(() => scrollTo(0, 200)); await page.waitForTimeout(400); await page.locator('[data-history]').click(); await page.waitForTimeout(3000); const down = await page.evaluate(() => (window as any).asked.filter((one: string) => one.includes('scrolls='))); say(down.length > 0, `scrolled, ${down.length} are asked for as far down`); await page.screenshot({ path: join(out, 'app-scrolled.png') }); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(40); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(1500); await page.screenshot({ path: join(out, 'app-scrolled-back.png') });
say(!kept().some((one) => one.includes('scrolls') || one.endsWith('.part')), 'none of those is kept'); say(Math.max(...Object.values(Object.groupBy(kept(), (one) => one.split('-')[0] as string)).map((all) => all?.length ?? 0)) <= 3, 'three sizes of each at most');
await app.close(); console.log(wrong ? `\n${wrong} went wrong` : '\nAll as it should be'); process.exit(wrong ? 1 : 0);
