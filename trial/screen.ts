// The same as flash.ts, but what's filmed is the screen, from outside the browser: a real window on a virtual display (xvfb-run). It's what someone would see.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { firefox, type Page } from '@playwright/test';
import { out, settled } from './app.ts';
import { make } from './made.ts';
const size = { width: 360, height: 740 }; const fps = 60; mkdirSync(out, { recursive: true });
const live = async (page: Page) => { const src = (await page.locator('.screen iframe:not([inert])').getAttribute('src')) ?? ''; const [, letter = '', step = ''] = /\/([A-Z]+)(\d+)\?/.exec(src) ?? []; return letter + step; };
const totals: Record<string, number> = { before: 0, after: 0 }; const browser = await firefox.launch({ headless: false }); const sides = [['before', '../before'], ['after', '.']] as const;
for (let turn = 0; turn < Number(process.env.TIMES || 1); turn++) for (const [side, code] of turn % 2 ? [...sides].reverse() : sides) {
	const app = await make({ versions: 3, steps: 7 }, { code }); const context = await browser.newContext({ baseURL: app.origin, viewport: size, hasTouch: true }); context.setDefaultTimeout(5000);
	const page = await context.newPage(); await page.goto(app.link); await page.goto('/open/order?version=B'); await settled(page); await page.waitForTimeout(1500); await page.locator('.place button').tap(); const panel = page.getByRole('dialog', { name: 'Tools' }); await panel.waitFor(); await page.waitForTimeout(700);
	const at = await page.evaluate(() => ({ x: Math.round((window as any).mozInnerScreenX), y: Math.round((window as any).mozInnerScreenY) })); const video = join(out, `screen-${side}-${turn}.mkv`);
	const film = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'x11grab', '-draw_mouse', '0', '-framerate', String(fps), '-video_size', `${size.width}x${size.height}`, '-i', `${process.env.DISPLAY}+${at.x},${at.y}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '10', '-pix_fmt', 'yuv444p', video], { stdio: ['pipe', 'inherit', 'inherit'] }); await page.waitForTimeout(700);
	const now = async (what: string) => { for (let n = 0; n < 60; n++) { if ((await live(page)) === what) return; await page.waitForTimeout(40); } throw new Error(`${what} never showed`); }; let switches = 0;
	const tab = async (letter: string, what: string) => { switches++; await panel.getByRole('tab', { name: new RegExp(`^Version ${letter}\\b`) }).tap(); await now(what); await page.waitForTimeout(260); }; const press = async (name: string, what: string) => { switches++; await page.getByRole('button', { name }).tap(); await now(what); await page.waitForTimeout(260); };
	for (let n = 0; n < 5; n++) { await tab('C', 'C2'); await tab('A', 'A1'); await tab('B', 'B7'); } for (let n = 0; n < 2; n++) { for (const step of [6, 5, 4, 3]) await press('Back a step', `B${step}`); await press('Forward a step', 'B4'); await press('Back to B v7', 'B7'); }
	await page.waitForTimeout(300); const ended = new Promise((done) => film.on('exit', done)); film.stdin.write('q'); await ended; await context.close(); await app.stop();
	const read = execFileSync('ffmpeg', ['-v', 'error', '-i', video, '-vf', 'crop=iw*0.6:ih*0.3:iw*0.1:ih*0.12,scale=6:4:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }); const each = 72; const frames = Array.from({ length: read.length / each }, (_, n) => read.subarray(n * each, (n + 1) * each));
	const gray = (one: Uint8Array) => { let most = 0; for (let n = 0; n < each; n += 3) if (Math.max(one[n]!, one[n + 1]!, one[n + 2]!) - Math.min(one[n]!, one[n + 1]!, one[n + 2]!) < 70) most++; return most; };
	const empty = frames.flatMap((one, n) => (gray(one) ? [n] : [])); const changes = frames.slice(1).filter((one, n) => [0, 1, 2].reduce((sum, c) => sum + Math.abs(one[c]! - frames[n]![c]!), 0) > 40).length; totals[side] = totals[side]! + empty.length;
	console.log(`${side}: at ${at.x},${at.y}, ${switches} switches, ${frames.length} frames of the screen, ${changes} changes of color, ${empty.length} with something but a page ${empty.slice(0, 20).join(', ')}`);
	if (turn === 0) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', 'fps=4,scale=150:-1,tile=8x3', '-frames:v', '1', join(out, `screen-${side}.png`)]);
	for (const one of empty.slice(0, 3)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', `select=between(n\\,${one - 1}\\,${one + 1}),scale=240:-1,tile=3x1`, '-frames:v', '1', '-fps_mode', 'passthrough', join(out, `screen-${side}-${turn}-${one}.png`)]); execFileSync('rm', [video]);
}
console.log(JSON.stringify(totals)); await browser.close(); process.exit(0);
