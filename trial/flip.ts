// How it moves in the app itself, before and after: open History, go back three steps, open that one.

import { mkdirSync, readdirSync, renameSync, rmSync, statSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { _electron, type Page } from '@playwright/test';
import { openB, out, settled } from './app.ts';
import { fill } from './steps.ts';
const size = { width: 1024, height: 672 };
const cuts: string[] = [];
let isQuick = false;
const to = async (page: Page, x: number, y: number) => { await page.mouse.move(x, y, { steps: 40 }); await page.waitForTimeout(200); };
const press = async (page: Page, one: ReturnType<Page['locator']>) => { const at = await one.boundingBox(); if (!at) throw new Error('nothing to press'); await to(page, at.x + at.width / 2, at.y + at.height / 2); await page.mouse.down(); await page.waitForTimeout(70); await page.mouse.up(); };
const does: Record<string, (page: Page) => Promise<unknown>> = {
	before: async (page) => { for (const letter of ['C', 'A', 'B', 'C', 'B']) { await press(page, page.getByRole('tab', { name: new RegExp(`^Version ${letter}\\b`) })); await page.waitForTimeout(700); } await page.waitForTimeout(1600); },
	after: (page) => does.before!(page),
};
for (const take of [1, 2, 3, 4]) for (const colorScheme of ["dark"] as ("light" | "dark")[]) for (const [side, code] of [["before", "../before"], ["after", "."]] as const) {
	isQuick = take > 4; const data = join(out, `data-flip-${side}-${colorScheme}-${take}`); mkdirSync(data, { recursive: true }); fill(data, { count: 7, several: true }); const dir = join(out, 'video'); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
	const began = Date.now(); const app = await _electron.launch({ cwd: resolve(code), args: ['.'], colorScheme, recordVideo: { dir, size }, env: { ...process.env, ARTIFACTS_DATA: data, PATH: `${resolve('trial/bin')}:${process.env.PATH}` } as Record<string, string> }); const page = await app.firstWindow(); const shown = Date.now(); await page.waitForURL(/127/); await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height), size); await settled(page); await openB(page); await page.waitForTimeout(6000);
	await page.evaluate(() => { const dot = document.createElement('div'); dot.style.cssText = 'position:fixed;z-index:9999;width:16px;height:16px;margin:-8px;border-radius:50%;background:#0008;border:2px solid #fff;pointer-events:none;left:0;top:0;translate:640px 420px'; document.body.append(dot); addEventListener('pointermove', (event) => { dot.style.translate = `${event.clientX}px ${event.clientY}px`; }, true); }); await page.mouse.move(640, 420); await page.waitForTimeout(500);
	const from = (Date.now() - shown) / 1000; await page.waitForTimeout(1500); await does[side]!(page); await app.close(); const raw = readdirSync(dir).filter((one) => one.endsWith('.webm')).sort((a, b) => statSync(join(dir, b)).size - statSync(join(dir, a)).size); console.log(side, colorScheme, from, (shown - began) / 1000, raw.join());
	if (raw[0]) renameSync(join(dir, raw[0]), join(out, `raw-flip-${side}-${colorScheme}-${take}.webm`));
	cuts.push(`flip-${side}-${colorScheme}-${take} ${from}`);
}
appendFileSync(join(out, 'cuts.txt'), `${cuts.join('\n')}\n`); process.exit(0);
