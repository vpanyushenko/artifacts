// Whether anything but a prototype's page shows, for even a frame, as the panel goes through versions and steps by touch. Each page is one strong color, so what's nearly gray is none of them.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, firefox, type Page, webkit } from '@playwright/test';
import { out, settled } from './app.ts';
import { make } from './made.ts';
const engine = process.env.BROWSER || 'chromium'; const size = { width: 360, height: 740 };
const browser = await { chromium, firefox, webkit }[engine as 'chromium']!.launch();
const live = async (page: Page) => { const src = (await page.locator('.screen iframe:not([inert])').getAttribute('src')) ?? ''; const [, letter = '', step = ''] = /\/([A-Z]+)(\d+)\?/.exec(src) ?? []; return letter + step; };
let wrong = 0;
const sides = [['before', '../before'], ['after', '.']] as const; const turns = Number(process.env.TIMES || 1); const totals: Record<string, number> = {};
for (const [side, code] of Array.from({ length: turns }, (_, at) => (at % 2 ? [...sides].reverse() : [...sides])).flat()) {
	const app = await make({ versions: 3, steps: 7 }, { code }); const dir = join(out, `frames-${side}`); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
	const context = await browser.newContext({ baseURL: app.origin, viewport: size, hasTouch: true, ...(engine !== 'firefox' && { isMobile: true }), ...(engine !== 'chromium' && { recordVideo: { dir, size } }) }); context.setDefaultTimeout(5000);
	const page = await context.newPage(); await page.goto(app.link); await page.goto('/open/order?version=B'); await settled(page); await page.waitForTimeout(1500);
	await page.locator('.place button').tap(); await page.getByRole('dialog', { name: 'Tools' }).waitFor(); await page.waitForTimeout(700);
	const began: number[] = []; let n = 0; const from = Date.now();
	if (engine === 'chromium') { const cdp = await context.newCDPSession(page); cdp.on('Page.screencastFrame', ({ data, sessionId }) => { writeFileSync(join(dir, `${String(++n).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64')); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined); }); await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, everyNthFrame: 1 }); }
	const panel = page.getByRole('dialog', { name: 'Tools' }); const now = async (what: string) => { for (let at = 0; at < 60; at++) { if ((await live(page)) === what) return; await page.waitForTimeout(40); } throw new Error(`${what} never showed, ${await live(page)} did`); };
	const tab = async (letter: string, what: string) => { began.push(n); await panel.getByRole('tab', { name: new RegExp(`^Version ${letter}\\b`) }).tap(); await now(what); await page.waitForTimeout(260); };
	const press = async (name: string, what: string) => { began.push(n); await page.getByRole('button', { name }).tap(); await now(what); await page.waitForTimeout(260); };
	for (let turn = 0; turn < 5; turn++) { await tab('C', 'C2'); await tab('A', 'A1'); await tab('B', 'B7'); }
	for (let turn = 0; turn < 2; turn++) { for (const step of [6, 5, 4, 3]) await press('Back a step', `B${step}`); await press('Forward a step', 'B4'); await press('Back to B v7', 'B7'); }
	const to = Date.now(); await page.waitForTimeout(300); await context.close(); await app.stop();
	const video = readdirSync(dir).find((one) => one.endsWith('.webm'));
	const input = video ? ['-i', join(dir, video)] : ['-framerate', '30', '-i', join(dir, '%05d.jpg')];
	// A strip of the page, clear of the panel at the foot and of the comment's own marks.
	const read = execFileSync('ffmpeg', ['-v', 'error', ...input, '-vf', 'crop=iw*0.6:ih*0.3:iw*0.1:ih*0.12,scale=6:4:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
	const each = 6 * 4 * 3; const frames = Array.from({ length: read.length / each }, (_, at) => read.subarray(at * each, (at + 1) * each));
	const gray = (one: Uint8Array) => { let most = 0; for (let at = 0; at < each; at += 3) { const [r, g, b] = [one[at]!, one[at + 1]!, one[at + 2]!]; if (Math.max(r, g, b) - Math.min(r, g, b) < 70) most++; } return most; };
	const first = frames.findIndex((one) => gray(one) === 0); const empty = frames.flatMap((one, at) => (at >= first && gray(one) > 0 ? [at + 1] : []));
	const changes = frames.slice(1).filter((one, at) => Math.abs(one[0]! - frames[at]![0]!) + Math.abs(one[1]! - frames[at]![1]!) + Math.abs(one[2]! - frames[at]![2]!) > 40).length;
	console.log(`${side}: ${began.length} switches in ${((to - from) / 1000).toFixed(1)} s, ${frames.length - first} frames seen, ${changes} changes of color, ${empty.length} frames with something but a page${empty.length ? ` (${empty.slice(0, 40).join(', ')})` : ''}`);
	totals[side] = (totals[side] ?? 0) + empty.length; const take = Object.values(totals).length + Math.round(from / 1000) % 10000; for (const one of empty.slice(0, 5)) execFileSync('ffmpeg', ['-v', 'error', '-y', ...input, '-vf', `select=between(n\\,${one - 2}\\,${one}),scale=240:-1,tile=3x1`, '-frames:v', '1', '-fps_mode', 'passthrough', join(out, `flash-${side}-${take}-${one}.png`)]);
	if (!empty.length && turns === 1) execFileSync('ffmpeg', ['-v', 'error', '-y', ...input, '-vf', `select=gt(n\\,${first + 20}),scale=180:-1,tile=8x3`, '-frames:v', '1', '-fps_mode', 'passthrough', join(out, `flash-${side}.png`)]);
	rmSync(dir, { recursive: true, force: true }); if (changes < 20) { wrong++; console.log('WRONG: too few changes seen to tell'); } if (side === 'after' && empty.length) wrong++;
}
console.log(JSON.stringify(totals)); console.log(wrong ? '\nWRONG' : `\nNothing but a page in ${engine}`); await browser.close(); process.exit(wrong ? 1 : 0);
