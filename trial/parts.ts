// How many frames a second History holds with 40 steps: opening, following a trackpad, a flick through many, and closing.
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { _electron, type Page } from '@playwright/test';
import { open, out, quit, settled } from './app.ts';
import { fill, serve } from './steps.ts';
const kind = process.env.KIND ?? 'chromium';
const data = join(out, 'data-fps');
let page: Page; let close: () => Promise<unknown>; let app: Awaited<ReturnType<typeof _electron.launch>> | undefined;
if (kind === 'electron') {
	mkdirSync(data, { recursive: true }); fill(data, { count: 40 });
	app = await _electron.launch({ args: ['--force-device-scale-factor=2', '.'], env: { ...process.env, ARTIFACTS_DATA: data } as Record<string, string> }); page = await app.firstWindow(); await page.waitForURL(/127/); close = () => app!.close();
} else { const server = await serve({ count: 40 }); page = await open(server as never, '/', { viewport: { width: 1360, height: 860 }, deviceScaleFactor: 2 }); close = () => server.stop(); }
await settled(page); await page.waitForTimeout(25_000);
const cdp = kind === 'webkit' || kind === 'firefox' ? undefined : await page.context().newCDPSession(page);
const about = await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl'); const info = gl?.getExtension('WEBGL_debug_renderer_info'); return { ratio: devicePixelRatio, width: innerWidth, height: innerHeight, drawnBy: info && gl?.getParameter(info.UNMASKED_RENDERER_WEBGL) }; });
console.log(kind, JSON.stringify(about));
const watch = () => page.evaluate(() => { const all: number[] = []; (window as any).seen = all; const next = (now: number) => { all.push(now); (window as any).watching = requestAnimationFrame(next); }; (window as any).watching = requestAnimationFrame(next); });
const read = () => page.evaluate(() => { cancelAnimationFrame((window as any).watching); return (window as any).seen as number[]; });
let isTraced = false;
async function measure(name: string, does: () => Promise<unknown>) {
	const events: any[] = [];
	if (cdp && isTraced) { cdp.removeAllListeners('Tracing.dataCollected'); cdp.on('Tracing.dataCollected', ({ value }) => events.push(...value)); await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['cc', 'benchmark', 'blink', 'gpu', 'viz', 'toplevel', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'devtools.timeline', '__metadata'] } } as never).catch((error) => console.log(`      no trace: ${error.message.split('\n')[0]}`)); }
	await watch(); await does(); const all = await read();
	if (cdp && isTraced) { const ended = new Promise((done) => cdp.once('Tracing.tracingComplete', done)); await cdp.send('Tracing.end').then(() => ended, () => undefined); }
	const gaps = all.slice(1).map((at, n) => at - (all[n] as number)).sort((a, b) => a - b); const total = gaps.reduce((sum, one) => sum + one, 0);
	const at = (part: number) => (gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * part))] ?? 0).toFixed(1);
	const states: Record<string, number> = {}; for (const one of events) { const state = one.args?.chrome_frame_reporter?.state ?? one.args?.frame_reporter?.state; if (state) states[state] = (states[state] ?? 0) + 1; }
	const long = events.filter((one) => one.name === 'RunTask' && one.dur > 16_000).map((one) => Math.round(one.dur / 1000));
	const line = { name, frames: gaps.length, aSecond: Number(((gaps.length / total) * 1000).toFixed(1)), middle: at(0.5), p95: at(0.95), p99: at(0.99), longest: at(1), over20ms: gaps.filter((one) => one > 20).length, ...(cdp && { frameStates: states, longTasks: long }) };
	console.log(JSON.stringify(line)); if (cdp && isTraced) { const names = new Map(events.filter((one) => one.name === 'thread_name').map((one) => [`${one.pid} ${one.tid}`, one.args.name])); const sums: Record<string, number> = {}; for (const one of events) if (one.ph === 'X' && one.dur && /^(Paint|Layerize|Commit|UpdateLayerTree|UpdateLayoutTree|Layout|PrePaint|Decode Image|Draw LazyPixelRef|RasterTask|ImageDecodeTask|FunctionCall|FireAnimationFrame|EvaluateScript|ParseHTML|HitTest|Decode LazyPixelRef|GPUTask|SwapBuffers|DrawFrame|Display::DrawAndSwap|SkiaRenderer::.*|MajorGC|MinorGC|V8.GC.*|EventDispatch|RunMicrotasks)$/.test(one.name)) { const key = `${names.get(`${one.pid} ${one.tid}`) ?? one.tid} · ${one.name}`; sums[key] = (sums[key] ?? 0) + one.dur / 1000; } console.log('      ' + Object.entries(sums).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, ms]) => `${name} ${Math.round(ms)}`).join(' | ')); } return line;
}
const list = page.getByRole('listbox'); const all: object[] = [];
const run = async (name: string, does: () => Promise<unknown>) => all.push(await measure(name, does));
const hold = (dy: number, times: number) => page.evaluate(async ({ dy, times }) => { const over = document.querySelector('[role=listbox]') as HTMLElement; const box = over.getBoundingClientRect(); for (let n = 0; n < times; n++) { over.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true, clientX: box.x + 200, clientY: box.y + 300 })); await new Promise((done) => requestAnimationFrame(done)); } }, { dy, times });
const variants: Record<string, string> = {
	'as it is': '', 'no pictures': '.card .page img { display: none !important }', 'no chips': '.card > .group { display: none !important }', 'square': '.card, .card .screen, .card .page, .card .haze { border-radius: 0 !important }', 'no shadow': '.lifted::before { display: none !important }', 'no haze': '.haze { display: none !important }',
	'no pages behind': '.lifted:not(:has(> .screen)) { display: none !important }', 'no live page': '.card iframe { visibility: hidden !important }', 'no bar': 'fieldset > div:not([role]) { display: none !important }',
};
for (let turn = 1; turn <= 3; turn++) for (const [name, css] of Object.entries(variants)) {
	await page.evaluate((css) => { let style = document.getElementById('variant'); if (!style) { style = document.createElement('style'); style.id = 'variant'; document.head.append(style); } style.textContent = css; }, css);
	await page.waitForTimeout(600);
	await run(`${name}: opening`, async () => { await page.locator('[data-history]').click(); await page.waitForTimeout(600); });
	await run(`${name}: following`, () => hold(-8, 100));
	await page.waitForTimeout(700);
	await run(`${name}: a flick`, () => hold(-60, 80));
	await page.waitForTimeout(900);
	await run(`${name}: closing`, async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(500); });
	await page.waitForTimeout(600);
}
if (cdp) {
	await page.evaluate(() => { const style = document.getElementById('variant'); if (style) style.textContent = ''; });
	for (const name of ['opening', 'closing']) {
		await page.waitForTimeout(1500); if (name === 'closing') { await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(1500); }
		const events: any[] = []; cdp.on('Tracing.dataCollected', ({ value }) => events.push(...value));
		await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['cc', 'viz', 'gpu', 'toplevel', 'devtools.timeline', 'disabled-by-default-devtools.timeline', '__metadata'] } } as never);
		await page.evaluate(() => (document.querySelector('[data-history]') as HTMLElement).click()); await page.waitForTimeout(700);
		const ended = new Promise((done) => cdp.once('Tracing.tracingComplete', done)); await cdp.send('Tracing.end'); await ended;
		const names = new Map(events.filter((one) => one.name === 'thread_name').map((one) => [`${one.pid} ${one.tid}`, one.args.name]));
		const all = events.filter((one) => one.ph === 'X' && one.dur > 6000).sort((a, b) => a.ts - b.ts); const from = all[0]?.ts ?? 0;
		console.log(`${name}, what took over 6 ms:`); for (const one of all.slice(0, 160)) console.log(`      ${Math.round((one.ts - from) / 1000)} ${names.get(`${one.pid} ${one.tid}`)} ${one.name} ${Math.round(one.dur / 1000)} ${one.args?.data?.functionName ?? ''}`);
	}
}
writeFileSync(join(out, `parts-${kind}.json`), JSON.stringify({ about, all }, null, '\t'));
await page.screenshot({ path: join(out, `parts-${kind}.png`) }); await close(); await quit();
