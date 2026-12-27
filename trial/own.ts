// The same as flash.ts in the app's own window on a Mac, in dark, where an empty page was a dark blink: versions from the switch, steps from the chat. Each page is one strong color, so what's nearly gray is none of them.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { _electron, type Page } from '@playwright/test';
import { out, settled } from './app.ts';
import { make } from './made.ts';
const size = { width: 1024, height: 672 }; let wrong = 0;
const live = async (page: Page) => { const src = (await page.locator('.screen iframe:not([inert])').getAttribute('src')) ?? ''; const [, letter = '', step = ''] = /\/([A-Z]+)(\d+)\?/.exec(src) ?? []; return letter + step; };
for (const [side, code] of ([['bare', '../before'], ['after', '.']] as const).filter(([side]) => side === (process.env.SIDE || side))) {
	const made = await make({ versions: 3, steps: 7 }, { code }); const { data } = made as unknown as { data: string }; await made.stop();
	const dir = join(out, `video-${side}`); mkdirSync(dir, { recursive: true });
	const app = await _electron.launch({ cwd: resolve(code), args: ['.'], colorScheme: 'dark', recordVideo: { dir, size }, env: { ...process.env, ARTIFACTS_DATA: resolve(data), PATH: `${resolve('trial/bin')}:${process.env.PATH}` } as Record<string, string> });
	const page = await app.firstWindow(); await page.waitForURL(/127/); await app.evaluate(({ BrowserWindow }, to) => BrowserWindow.getAllWindows()[0]?.setContentSize(to.width, to.height), size); await settled(page); await page.waitForTimeout(2500);
	const now = async (what: string) => { for (let n = 0; n < 80; n++) { if ((await live(page)) === what) return; await page.waitForTimeout(25); } throw new Error(`${what} never showed, ${await live(page)} did`); }; let switches = 0;
	const tab = async (letter: string, what: string) => { switches++; await page.getByRole('tab', { name: new RegExp(`^Version ${letter}\\b`) }).click(); await now(what); await page.waitForTimeout(300); };
	const step = async (number: number) => { switches++; await page.getByRole('button', { name: `B is now v${number}`, exact: true }).click(); await now(`B${number}`); await page.waitForTimeout(300); };
	const from = (await page.evaluate(() => performance.now())) / 1000;
	for (let n = 0; n < 6; n++) { await tab('C', 'C2'); await tab('A', 'A1'); await tab('B', 'B7'); } for (const number of [6, 5, 4, 3, 4, 5]) await step(number);
	await page.waitForTimeout(500); await app.close(); const raw = readdirSync(dir).sort((a, b) => statSync(join(dir, b)).size - statSync(join(dir, a)).size)[0] ?? ''; const video = join(dir, raw);
	// A strip of the page at the right, under its tools and clear of the marks and of the way back at its foot.
	const read = execFileSync('ffmpeg', ['-v', 'error', '-i', video, '-vf', 'crop=iw*0.3:ih*0.3:iw*0.6:ih*0.35,scale=6:4:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }); const each = 72; const frames = Array.from({ length: read.length / each }, (_, n) => read.subarray(n * each, (n + 1) * each));
	const gray = (one: Uint8Array) => { let most = 0; for (let n = 0; n < each; n += 3) if (Math.max(one[n]!, one[n + 1]!, one[n + 2]!) - Math.min(one[n]!, one[n + 1]!, one[n + 2]!) < 70) most++; return most; };
	const first = frames.findIndex((one, n) => n > 10 && gray(one) === 0 && gray(frames[n + 10] ?? one) === 0); const last = frames.findLastIndex((one) => gray(one) === 0); const seen = frames.slice(first, last + 1); const empty = seen.flatMap((one, n) => (gray(one) ? [n + first] : []));
	const changes = seen.slice(1).filter((one, n) => [0, 1, 2].reduce((sum, c) => sum + Math.abs(one[c]! - seen[n]![c]!), 0) > 40).length;
	console.log(`${side}: ${switches} switches from ${from.toFixed(1)} s, ${seen.length} frames seen, ${changes} changes of color, ${empty.length} frames with something but a page ${empty.slice(0, 30).join(', ')}`);
	for (const one of empty.slice(0, 4)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', `select=between(n\\,${one - 1}\\,${one + 1}),scale=480:-1,tile=3x1`, '-frames:v', '1', '-fps_mode', 'passthrough', join(out, `own-${side}-${one}.png`)]);
	execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '6', '-i', video, '-vf', 'fps=3,scale=240:-1,tile=6x5', '-frames:v', '1', join(out, `own-${side}.png`)]); rmSync(dir, { recursive: true }); if (changes < 15) { wrong++; console.log('WRONG: too few changes seen to tell'); } if (side === 'after' && empty.length) wrong++;
}
console.log(wrong ? '\nWRONG' : '\nNothing but a page in the app'); process.exit(wrong ? 1 : 0);
