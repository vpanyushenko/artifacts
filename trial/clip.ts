// Two clips, on the code before and after: a comment's box as the page is scrolled, and Undo.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { middle, out, run, settled } from './app.ts';
mkdirSync(join(out, 'video'), { recursive: true }); const size = { width: 1100, height: 680 }; const browser = await chromium.launch(); const field = (page: Page) => page.getByRole('textbox', { name: 'Your comment' });
const to = async (page: Page, x: number, y: number) => { await page.mouse.move(x, y, { steps: 28 }); await page.waitForTimeout(250); };
const go = async (page: Page, name: string | RegExp, role: 'button' | 'menuitem' = 'button') => { const at = await page.getByRole(role, { name }).first().boundingBox(); if (!at) throw new Error(`No ${name}`); await to(page, at.x + at.width / 2, at.y + at.height / 2); await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up(); };
const wheel = async (page: Page, by: number) => { for (let n = 0; n < Math.abs(by) / 2; n++) { await page.mouse.wheel(0, 2 * Math.sign(by)); await page.waitForTimeout(16); } };
const clips: Record<string, (page: Page) => Promise<void>> = {
	scroll: async (page) => { const { x, y } = await middle(page, 'li:nth-child(3) h2'); await to(page, x, y); await page.mouse.down(); await page.mouse.up(); await field(page).waitFor(); await field(page).pressSequentially('Say how many are left', { delay: 55 }); await page.waitForTimeout(900); await to(page, 760, 420); await wheel(page, 90); await page.waitForTimeout(1000); await wheel(page, 210); await page.waitForTimeout(1300); await wheel(page, -240); await page.waitForTimeout(1700); },
	undo: async (page) => { await go(page, /^Comment 1/); await page.waitForTimeout(800); await go(page, 'Edit or delete'); await page.waitForTimeout(700); await go(page, 'Delete', 'menuitem'); await to(page, 420, 300); await page.waitForTimeout(2600); await go(page, /^Undo$/); await page.waitForTimeout(1900); },
};
for (const [name, does] of Object.entries(clips).slice(0, 1)) for (const [side, code] of [['before', '../before'], ['after', '.']] as const) {
	const app = await run('one', { code }); const context = await browser.newContext({ viewport: size, recordVideo: { dir: join(out, 'video'), size }, baseURL: app.origin }); const page = await context.newPage(); const began = Date.now(); await page.goto(app.link); await page.goto('/open/order'); await settled(page); await page.waitForTimeout(1800);
	await page.evaluate(() => { const dot = document.createElement('div'); dot.style.cssText = 'position:fixed;z-index:9999;width:16px;height:16px;margin:-8px;border-radius:50%;background:#0008;border:2px solid #fff;pointer-events:none;left:0;top:0;translate:550px 560px'; document.body.append(dot); addEventListener('pointermove', (event) => { dot.style.translate = `${event.clientX}px ${event.clientY}px`; }, true); }); await page.mouse.move(550, 560); await page.waitForTimeout(400);
	const from = (Date.now() - began) / 1000; await page.waitForTimeout(1100); await does(page); await context.close(); await app.stop(); const [raw = ''] = readdirSync(join(out, 'video')); renameSync(join(out, 'video', raw), join(out, 'raw.webm')); execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(from), '-i', join(out, 'raw.webm'), '-c:v', 'libvpx-vp9', '-crf', '24', '-b:v', '0', join(out, `${name}-${side}.webm`)]); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(out, `${name}-${side}.webm`), '-vf', 'fps=1,scale=440:-1,tile=5x3', '-frames:v', '1', join(out, `${name}-${side}.png`)]); console.log(name, side, from);
}
await browser.close(); process.exit(0);
