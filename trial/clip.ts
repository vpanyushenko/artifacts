// How it moves in the app itself, before and after: open History, go back three steps, open that one.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { _electron, type Page } from '@playwright/test';
import { openB, out, settled } from './app.ts';
import { fill } from './steps.ts';
const size = { width: 1024, height: 672 };
const to = async (page: Page, x: number, y: number) => { await page.mouse.move(x, y, { steps: 40 }); await page.waitForTimeout(200); };
const press = async (page: Page, one: ReturnType<Page['locator']>) => { const at = await one.boundingBox(); if (!at) throw new Error('nothing to press'); await to(page, at.x + at.width / 2, at.y + at.height / 2); await page.mouse.down(); await page.waitForTimeout(70); await page.mouse.up(); };
const does: Record<string, (page: Page) => Promise<unknown>> = {
	before: async (page) => { await press(page, page.getByRole('button', { name: /^History/ }).first()); await page.waitForTimeout(1500); await press(page, page.getByRole('menuitemradio').nth(3)); await page.waitForTimeout(1900); },
	after: async (page) => { await press(page, page.locator('[data-history]')); await page.waitForTimeout(1700); await to(page, 700, 380); for (let step = 0; step < 3; step++) { await page.getByRole('listbox').evaluate(async (over) => { const began = performance.now(); let went = 0; while (went < 160) { const now = await new Promise<number>((done) => requestAnimationFrame(done)); const at = Math.min(1, Math.max(0, now - began) / 650); const to = 160 * (at < 0.5 ? 2 * at * at : 1 - 2 * (1 - at) ** 2); if (to - went >= 0.5 || at === 1) { over.dispatchEvent(new WheelEvent('wheel', { deltaY: went - to, bubbles: true, cancelable: true, clientX: 700, clientY: 380 })); went = to; } if (at === 1) break; } }); await page.waitForTimeout(1300); } await press(page, page.getByRole('button', { name: /^Open v/ })); await page.waitForTimeout(2800); },
};
for (const colorScheme of ['light', 'dark'] as const) for (const [side, code] of [['before', '../before'], ['after', '.']] as const) {
	const data = join(out, `data-clip-${side}-${colorScheme}`); mkdirSync(data, { recursive: true }); fill(data, { count: 7, several: true }); const dir = join(out, 'video'); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
	const began = Date.now(); const app = await _electron.launch({ cwd: resolve(code), args: ['.'], colorScheme, recordVideo: { dir, size }, env: { ...process.env, ARTIFACTS_DATA: data, PATH: `${resolve('trial/bin')}:${process.env.PATH}` } as Record<string, string> }); const page = await app.firstWindow(); const shown = Date.now(); await page.waitForURL(/127/); await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height), size); await settled(page); await openB(page); await page.waitForTimeout(6000);
	await page.evaluate(() => { const dot = document.createElement('div'); dot.style.cssText = 'position:fixed;z-index:9999;width:16px;height:16px;margin:-8px;border-radius:50%;background:#0008;border:2px solid #fff;pointer-events:none;left:0;top:0;translate:640px 420px'; document.body.append(dot); addEventListener('pointermove', (event) => { dot.style.translate = `${event.clientX}px ${event.clientY}px`; }, true); }); await page.mouse.move(640, 420); await page.waitForTimeout(500);
	const from = (Date.now() - shown) / 1000; await page.waitForTimeout(1200); await does[side]!(page); await app.close(); const raw = readdirSync(dir).filter((one) => one.endsWith('.webm')).sort((a, b) => statSync(join(dir, b)).size - statSync(join(dir, a)).size); console.log(side, colorScheme, from, (shown - began) / 1000, raw.join());
	if (raw[0]) renameSync(join(dir, raw[0]), join(out, `raw-${side}-${colorScheme}.webm`)); const name = join(out, `clip-${side}-${colorScheme}`);
	execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(from), '-i', join(out, `raw-${side}-${colorScheme}.webm`), '-c:v', 'libvpx-vp9', '-crf', '24', '-b:v', '0', `${name}.webm`]); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${name}.webm`, '-vf', 'fps=2.5,scale=400:-1,tile=6x6', '-frames:v', '1', `${name}.png`]);
}
process.exit(0);
