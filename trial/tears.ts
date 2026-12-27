// Whether the recorder itself catches Firefox half way through a paint: a plain page of one color after another, with nothing of the app's in it. `twice` paints all of it once more just after, as the app does when the page before goes.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, firefox, webkit } from '@playwright/test';
import { out } from './app.ts';
const engine = process.env.BROWSER || 'chromium'; const size = { width: 360, height: 740 };
const browser = await { chromium, firefox, webkit }[engine as 'chromium']!.launch(); const totals = { once: 0, twice: 0 };
for (let turn = 0; turn < 4; turn++) for (const kind of ['once', 'twice'] as const) {
	const dir = join(out, `tears-${kind}-${turn}`); mkdirSync(dir, { recursive: true }); const context = await browser.newContext({ viewport: size, hasTouch: true, recordVideo: { dir, size } }); const page = await context.newPage();
	await page.setContent(`<body style="margin:0;background:#fafafa"><style>div{position:fixed;inset:0;visibility:hidden}</style>${['hsl(25 95% 38%)', 'hsl(215 95% 38%)', 'hsl(274 95% 38%)'].map((color) => `<div style="background:${color}"></div>`).join('')}<p style="position:fixed;left:8px;right:8px;bottom:8px;height:150px;margin:0;background:#fff;border-radius:16px"></p>`);
	await page.evaluate(() => { (document.querySelector('div') as HTMLElement).style.visibility = 'visible'; }); await page.waitForTimeout(800);
	for (let n = 1; n <= 40; n++) { await page.evaluate(({ n, kind }) => { const all = [...document.querySelectorAll<HTMLElement>('div')]; const was = all[(n - 1) % 3]!; const now = all[n % 3]!; now.style.visibility = 'visible'; if (kind === 'once') { was.style.visibility = 'hidden'; return; } was.style.zIndex = '-1'; setTimeout(() => { was.style.visibility = 'hidden'; was.style.zIndex = ''; }, 50); }, { n, kind }); await page.waitForTimeout(200); }
	await context.close(); const video = join(dir, readdirSync(dir)[0]!);
	const read = execFileSync('ffmpeg', ['-v', 'error', '-i', video, '-vf', 'crop=iw*0.6:ih*0.6:iw*0.1:ih*0.1,scale=6:8:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }); const each = 6 * 8 * 3;
	const grays = Array.from({ length: read.length / each }, (_, at) => { const one = read.subarray(at * each, (at + 1) * each); let most = 0; for (let i = 0; i < each; i += 3) if (Math.max(one[i]!, one[i + 1]!, one[i + 2]!) - Math.min(one[i]!, one[i + 1]!, one[i + 2]!) < 70) most++; return most; });
	const first = grays.indexOf(0); const torn = grays.flatMap((gray, at) => (at > first && gray ? [at] : [])); totals[kind] += torn.length; console.log(`${kind}: 40 changes, ${grays.length - first} frames, ${torn.length} not whole ${torn.slice(0, 20).join(', ')}`);
	for (const one of torn.slice(0, 2)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', `select=between(n\\,${one - 1}\\,${one + 1}),scale=240:-1,tile=3x1`, '-frames:v', '1', '-fps_mode', 'passthrough', join(out, `tears-${kind}-${turn}-${one}.png`)]); rmSync(dir, { recursive: true });
}
console.log(JSON.stringify(totals)); await browser.close(); process.exit(0);
