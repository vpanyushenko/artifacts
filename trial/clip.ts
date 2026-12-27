// How it moves on a phone, before and after: a finger's dot shows where it is.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { out, settled } from './app.ts';
import { make } from './made.ts';
const size = { width: 390, height: 760 };
type At = { x: number; y: number };
const does: Record<string, (page: Page, at: { tap: (one: ReturnType<Page['locator']>) => Promise<void>; drag: (one: ReturnType<Page['locator']>, to: At) => Promise<void> }) => Promise<unknown>> = {
	before: async (page, { tap }) => { await tap(page.getByRole('tab', { name: /^Version C/ })); await page.waitForTimeout(1300); await tap(page.getByRole('button', { name: /^History/ }).first()); await page.waitForTimeout(2200); },
	after: async (page, { tap, drag }) => { await drag(page.locator('.place button'), { x: 70, y: 300 }); await page.waitForTimeout(1300); await tap(page.locator('.place button')); await page.waitForTimeout(1500); await tap(page.locator('.panel').getByRole('tab', { name: /^Version C/ })); await page.waitForTimeout(2200); },
};
const browser = await chromium.launch(); const side = process.env.ONLY === 'before' ? 'before' : 'after';
for (const colorScheme of ['light', 'dark'] as const) {
	const app = await make({ versions: 3, steps: 7 }, { code: side === 'before' ? '../before' : '.' }); const dir = join(out, `video-${colorScheme}`); mkdirSync(dir, { recursive: true });
	const context = await browser.newContext({ baseURL: app.origin, viewport: size, hasTouch: true, isMobile: true, colorScheme, recordVideo: { dir, size } }); const page = await context.newPage(); const began = Date.now(); await page.goto(app.link); await page.goto('/open/order?version=B'); await settled(page); await page.waitForTimeout(1500);
	await page.evaluate(() => { const dot = document.createElement('div'); dot.id = 'finger'; dot.style.cssText = 'position:fixed;z-index:9999;width:28px;height:28px;margin:-14px;border-radius:50%;background:#0006;border:2px solid #fffc;pointer-events:none;left:0;top:0;translate:195px 420px;transition:scale .12s'; document.body.append(dot); });
	const cdp = await context.newCDPSession(page); const touch = (type: string, touchPoints: object[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints } as never); let last: At = { x: 195, y: 420 };
	const dot = (at: At, isDown: boolean) => page.evaluate(({ at, isDown }) => { const one = document.getElementById('finger')!; one.style.translate = `${at.x}px ${at.y}px`; one.style.scale = isDown ? '0.75' : '1'; }, { at, isDown });
	const go = async (to: At, isDown: boolean, ms: number) => { const from = last; const start = Date.now(); for (;;) { const part = Math.min(1, (Date.now() - start) / ms); const ease = part < 0.5 ? 2 * part * part : 1 - 2 * (1 - part) ** 2; last = { x: from.x + (to.x - from.x) * ease, y: from.y + (to.y - from.y) * ease }; await Promise.all([dot(last, isDown), isDown ? touch('touchMove', [last]) : undefined]); if (part === 1) return; await page.waitForTimeout(12); } };
	const middle = async (one: ReturnType<Page['locator']>) => { const at = (await one.boundingBox())!; return { x: at.x + at.width / 2, y: at.y + at.height / 2 }; };
	const down = async (one: ReturnType<Page['locator']>) => { await go(await middle(one), false, 650); await page.waitForTimeout(180); await dot(last, true); await touch('touchStart', [last]); await page.waitForTimeout(90); }; const up = async () => { await touch('touchEnd', []); await dot(last, false); };
	const from = (Date.now() - began) / 1000; await page.waitForTimeout(1100); await does[side]!(page, { tap: async (one) => { await down(one); await up(); }, drag: async (one, to) => { await down(one); await go(to, true, 900); await page.waitForTimeout(120); await up(); } }); await context.close(); await app.stop();
	const raw = join(dir, readdirSync(dir)[0]!); const name = join(out, `clip-${side}-${colorScheme}`); execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(from), '-i', raw, '-r', '30', '-c:v', 'libvpx-vp9', '-crf', '22', '-b:v', '0', `${name}.webm`]); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${name}.webm`, '-vf', 'fps=2,scale=200:-1,tile=8x2', '-frames:v', '1', `${name}.png`]); rmSync(dir, { recursive: true }); console.log(side, colorScheme, from);
}
await browser.close(); process.exit(0);
