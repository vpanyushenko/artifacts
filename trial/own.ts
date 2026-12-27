// The same as flash.ts in the app's own window on a Mac, in dark, where an empty page was a dark blink: steps from the chat, versions from the switch. Every frame the window draws is read, with when the page before was let go. Each page is one strong color, so what's nearly gray is none of them.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { _electron, type Page } from '@playwright/test';
import { out, settled } from './app.ts';
import { make } from './made.ts';
const size = { width: 1024, height: 672 }; const side = process.env.SIDE || 'after'; const code = side === 'after' ? '.' : '../before'; let wrong = 0;
const live = async (page: Page) => { const src = (await page.locator('.screen iframe:not([inert])').getAttribute('src')) ?? ''; const [, letter = '', step = ''] = /\/([A-Z]+)(\d+)\?/.exec(src) ?? []; return letter + step; };
const made = await make({ versions: 3, steps: 7 }, { code }); const { data } = made as unknown as { data: string }; await made.stop();
const dir = join(out, 'data-frames'); mkdirSync(dir, { recursive: true });
const app = await _electron.launch({ cwd: resolve(code), args: ['.'], colorScheme: 'dark', env: { ...process.env, ARTIFACTS_DATA: resolve(data), PATH: `${resolve('trial/bin')}:${process.env.PATH}` } as Record<string, string> });
const page = await app.firstWindow(); page.setDefaultTimeout(6000); await page.waitForURL(/127/); await app.evaluate(({ BrowserWindow }, to) => BrowserWindow.getAllWindows()[0]?.setContentSize(to.width, to.height), size); await settled(page); await page.waitForTimeout(2000);
// What each frame of the prototype was, and when: shown, under or waiting.
await page.evaluate(() => { const said: string[] = []; (window as any).said = said; const name = (one: Element) => /\/([A-Z]+\d+)\?/.exec(one.getAttribute('src') ?? '')?.[1] ?? '?'; const now = () => (performance.timeOrigin + performance.now()) / 1000; const is = (one: Element) => (one.classList.contains('under') ? (one.classList.contains('waiting') ? 'waits' : 'UNDER') : 'shows'); new MutationObserver((all) => { for (const { type, target, addedNodes, removedNodes } of all) { if (type === 'attributes' && target instanceof HTMLIFrameElement) said.push(`${now()} ${name(target)} ${is(target)}`); for (const one of addedNodes) if (one instanceof HTMLIFrameElement) said.push(`${now()} ${name(one)} came`); for (const one of removedNodes) if (one instanceof HTMLIFrameElement) said.push(`${now()} ${name(one)} went`); } }).observe(document.querySelector('.screen')!, { subtree: true, childList: true, attributeFilter: ['class'], attributes: true }); });
const cdp = await page.context().newCDPSession(page); const at: number[] = [];
cdp.on('Page.screencastFrame', ({ data: jpeg, sessionId, metadata }) => { at.push(metadata.timestamp ?? 0); writeFileSync(join(dir, `${String(at.length).padStart(5, '0')}.jpg`), Buffer.from(jpeg, 'base64')); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined); });
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, everyNthFrame: 1 });
const now = async (what: string) => { for (let n = 0; n < 160; n++) { if ((await live(page)) === what) return; await page.waitForTimeout(20); } throw new Error(`${what} never showed, ${await live(page)} did`); }; let switches = 0;
const tab = async (letter: string, what: string) => { switches++; await page.getByRole('tab', { name: new RegExp(`^Version ${letter}\\b`) }).click(); await now(what); await page.waitForTimeout(260); };
const step = async (number: number) => { switches++; await page.getByRole('button', { name: `B is now v${number}`, exact: true }).click(); await now(`B${number}`); await page.waitForTimeout(260); };
const began = Date.now(); for (let n = 0; n < 4; n++) { await tab('C', 'C2'); await tab('A', 'A1'); await tab('B', 'B7'); } for (let n = 0; n < 8; n++) for (const number of [6, 5, 4, 3]) await step(number);
await page.waitForTimeout(400); const took = (Date.now() - began) / 1000; const said = (await page.evaluate(() => (window as any).said)) as string[]; await cdp.send('Page.stopScreencast'); await page.waitForTimeout(300); await app.close();
// A strip of the page at the right, under its tools and clear of the marks and of the way back at its foot.
const input = ['-framerate', '30', '-i', join(dir, '%05d.jpg')];
const read = execFileSync('ffmpeg', ['-v', 'error', ...input, '-vf', 'crop=iw*0.3:ih*0.3:iw*0.6:ih*0.35,scale=6:4:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }); const each = 72; const frames = Array.from({ length: read.length / each }, (_, n) => read.subarray(n * each, (n + 1) * each));
const gray = (one: Uint8Array) => { let most = 0; for (let n = 0; n < each; n += 3) if (Math.max(one[n]!, one[n + 1]!, one[n + 2]!) - Math.min(one[n]!, one[n + 1]!, one[n + 2]!) < 70) most++; return most; };
const empty = frames.flatMap((one, n) => (gray(one) ? [n] : [])); const changes = frames.slice(1).filter((one, n) => [0, 1, 2].reduce((sum, c) => sum + Math.abs(one[c]! - frames[n]![c]!), 0) > 40).length;
console.log(`${side}: ${switches} switches in ${took.toFixed(1)} s, ${frames.length} frames drawn, ${changes} changes of color, ${empty.length} frames with something but a page ${empty.slice(0, 30).join(', ')}`);
for (const one of empty.slice(0, 12)) { const when = at[one]!; console.log(`  frame ${one}, ${Math.round(((at[one + 1] ?? when) - when) * 1000)} ms long: ${said.map((line) => { const [time, ...rest] = line.split(' '); return { ms: Math.round((Number(time) - when) * 1000), what: rest.join(' ') }; }).filter(({ ms }) => ms > -400 && ms < 120).map(({ ms, what }) => `${ms} ${what}`).join(', ')}`); }
// How long the page before was held, over all switches.
const held = said.flatMap((line, n) => { const [from, who, how] = line.split(' '); if (how !== 'UNDER') return []; const end = said.slice(n + 1).find((later) => later.split(' ')[1] === who); return end ? [Math.round((Number(end.split(' ')[0]) - Number(from)) * 1000)] : []; }).sort((a, b) => a - b);
if (held.length) console.log(`  held ${held.length} times: ${held[0]} ms at least, ${held[held.length >> 1]} in the middle, ${held.at(-1)} at most`);
for (const one of empty.slice(0, 3)) execFileSync('ffmpeg', ['-v', 'error', '-y', ...input, '-vf', `select=between(n\\,${one - 1}\\,${one + 1}),scale=480:-1,tile=3x1`, '-frames:v', '1', '-fps_mode', 'passthrough', join(out, `own-${side}-${one}.png`)]);
rmSync(dir, { recursive: true }); if (changes < 30) { wrong++; console.log('WRONG: too few changes seen to tell'); } if (side === 'after' && empty.length) wrong++;
console.log(wrong ? '\nWRONG' : side === 'after' ? '\nNothing but a page in the app' : '\nRead'); process.exit(wrong ? 1 : 0);
