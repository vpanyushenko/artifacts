// A clip on the code before and after: a comment is made, waits, and is answered.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { kept, middle, out, run, type Running, settled } from './app.ts';
mkdirSync(join(out, 'video'), { recursive: true }); const size = { width: 1200, height: 720 }; const browser = await chromium.launch();
const field = (page: Page) => page.getByRole('textbox', { name: /^Your (comment|reply)$/ });
const to = async (page: Page, x: number, y: number) => { await page.mouse.move(x, y, { steps: 24 }); await page.waitForTimeout(200); };
const go = async (page: Page, what: ReturnType<Page['locator']>) => { const at = await what.first().boundingBox(); if (!at) throw new Error('Not there'); await to(page, at.x + at.width / 2, at.y + at.height / 2); await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up(); };
const answered = async (app: Running) => { for (let n = 0; n < 200; n++) { if ((kept(app, 'comments.json') as { words: string; answer?: object }[]).some((one) => one.words.startsWith('Say when') && one.answer)) return; await new Promise((done) => setTimeout(done, 80)); } };
const does = async (page: Page, app: Running) => { const { x, y } = await middle(page, '#change'); await to(page, x, y); await page.mouse.down(); await page.mouse.up(); await field(page).waitFor(); await page.waitForTimeout(500); await field(page).pressSequentially('Say when it’s ready', { delay: 50 }); await page.waitForTimeout(600); await page.keyboard.press('Enter'); await answered(app); await page.waitForTimeout(1500); await go(page, page.locator('.ground').getByRole('button', { name: /^Comment \d, done: Say when/ })); await page.waitForTimeout(1900); };
for (const [side, code] of [['before', '../before'], ['after', '.']] as const) {
	const app = await run('one', { code }); const context = await browser.newContext({ viewport: size, recordVideo: { dir: join(out, 'video'), size }, baseURL: app.origin }); const page = await context.newPage(); const began = Date.now(); await page.goto(app.link); await settled(page); await page.waitForTimeout(1500);
	await page.evaluate(() => { const dot = document.createElement('div'); dot.style.cssText = 'position:fixed;z-index:9999;width:16px;height:16px;margin:-8px;border-radius:50%;background:#0008;border:2px solid #fff;pointer-events:none;left:0;top:0;translate:800px 460px'; document.body.append(dot); addEventListener('pointermove', (event) => { dot.style.translate = `${event.clientX}px ${event.clientY}px`; }, true); }); await page.mouse.move(800, 460); await page.waitForTimeout(400);
	const from = (Date.now() - began) / 1000; await page.waitForTimeout(1100); await does(page, app).catch((error) => console.log(`WRONG ${side}: ${error.message}`)); await context.close(); await app.stop(); const [raw = ''] = readdirSync(join(out, 'video')); renameSync(join(out, 'video', raw), join(out, 'raw.webm'));
	execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(from), '-i', join(out, 'raw.webm'), '-c:v', 'libvpx-vp9', '-crf', '24', '-b:v', '0', join(out, `talk-${side}.webm`)]); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(out, `talk-${side}.webm`), '-vf', 'fps=1,scale=480:-1,tile=4x4', '-frames:v', '1', join(out, `talk-${side}.png`)]); console.log(side, from);
}
await browser.close(); process.exit(0);
