// The chat's clock as it gets one more digit, in the narrowest chats, before and after, light and dark.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { all, button, fill, kept, open, out, quit, run, settled } from './app.ts';

const engine = `${process.env.BROWSER || 'chromium'}${process.platform === 'darwin' ? '-mac' : ''}`;
mkdirSync(join(out, 'clock'), { recursive: true });
const times: Record<string, number> = { '9:59': 599, '10:00': 600, '59:59': 3599, '1:00:00': 3600 };
/** The window, and how wide the chat is in it. */
const windows = { 720: 288, 700: 280, 1280: 512 };
const says = ['is thinking', 'is working', 'is reading the page', 'is reading the pages', 'is writing the page', 'is writing B, 2 of 3', 'is changing B, 2 of 3', 'is making B, 2 of 3', 'is changing B, 10 of 12', 'got no answer, and is trying again'];
type Read = { side: string; look: string; width: string; time: string; shown: string; stop: number[]; clock: number; over: number; cut: Record<string, string[]> };
const reads: Read[] = [];
const wrong: string[] = [];
await all(Object.entries(windows).flatMap(([width, chat]) => (['light', 'dark'] as const).flatMap((look) => (['before', 'after'] as const).map((side) => async () => {
	const what = `${width}-${look}-${side}`;
	const data = join(out, `data-${what}`);
	mkdirSync(data, { recursive: true });
	fill(data, 'three');
	writeFileSync(join(data, 'server.json'), JSON.stringify({ told: true }));
	const app = await run('three', { code: side === 'before' ? '../before' : '.', data, isFilled: true });
	const page = await open(app, '/', { viewport: { width: Number(width), height: 800 }, deviceScaleFactor: 2, colorScheme: look });
	try {
		await page.addInitScript(() => { const real = Date.now.bind(Date); Object.defineProperty(Date, 'now', { value: () => (window as never as { frozen?: number }).frozen ?? real() }); });
		await page.reload();
		await settled(page);
		await page.getByRole('textbox', { name: /^Message to/ }).fill('Make the prices bigger in all three, and take your time');
		await page.keyboard.press('Enter');
		await button(page, 'Stop').waitFor();
		await page.waitForTimeout(600);
		const { began } = (kept(app, 'chat.json') as { turns: { began?: number }[] }).turns.at(-1) ?? {};
		if (!began) throw new Error('It has not begun');
		for (const [time, seconds] of Object.entries(times)) {
			await page.evaluate((now) => { (window as never as { frozen: number }).frozen = now; }, began + seconds * 1000 + 200);
			await page.getByText(time, { exact: true }).first().waitFor();
			await page.waitForTimeout(100);
			const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Stop' }) });
			await form.screenshot({ path: join(out, 'clock', `${what}-${time.replaceAll(':', '-')}-${engine}.png`) });
			const read = await page.evaluate((says) => {
				const status = [...document.querySelectorAll<HTMLElement>('[role="status"][aria-label]')].find((one) => /^(Claude|Codex)/.test(one.getAttribute('aria-label') ?? ''));
				const row = status?.parentElement?.parentElement;
				const words = status?.querySelector<HTMLElement>('.truncate');
				const clock = row?.querySelector<HTMLElement>('[data-elapsed-time]');
				const stop = row?.querySelector('button');
				if (!row || !words || !clock || !stop) return `row ${Boolean(row)}, words ${Boolean(words)}, clock ${Boolean(clock)}, stop ${Boolean(stop)}`;
				const at = stop.getBoundingClientRect();
				const cuts = () => ['Claude Code', 'Codex'].flatMap((name) => says.flatMap((one) => { words.textContent = `${name} ${one}`; return words.scrollWidth > words.clientWidth ? [`${name} ${one} (${words.clientWidth} of ${words.scrollWidth})`] : []; }));
				const was = words.textContent;
				const cut: Record<string, string[]> = { asIs: cuts() };
				Object.assign(row.style, { gap: '6px', paddingLeft: '0px' });
				cut.smallGaps = cuts();
				Object.assign(row.style, { gap: '8px', paddingLeft: '4px' });
				cut.usualGaps = cuts();
				row.removeAttribute('style');
				words.textContent = was;
				return { shown: clock.innerText.replace(/\s+/g, ' ').trim(), clock: Math.round(clock.getBoundingClientRect().width * 10) / 10, stop: [at.x, at.y, at.width, at.height].map((n) => Math.round(n * 10) / 10), over: row.scrollWidth - row.clientWidth, cut };
			}, says);
			if (typeof read === 'string') throw new Error(read);
			reads.push({ side, look, width: `${width} (chat ${chat})`, time, ...read });
		}
	} catch (error) {
		wrong.push(`${what}: ${(error as Error).message.split('\n')[0]}`);
		await page.screenshot({ path: join(out, `failed-${what}-${engine}.png`) }).catch(() => undefined);
	}
	await page.context().close();
	await app.stop();
}))), 4);
for (const one of reads.sort((a, b) => `${a.width}${a.look}${a.side}`.localeCompare(`${b.width}${b.look}${b.side}`))) {
	console.log(`${one.width}, ${one.look}, ${one.side}, ${one.time}: says “${one.shown}”, ${one.clock} wide, Stop at ${one.stop.join(', ')}, over by ${one.over}`);
	if (one.look === 'light') for (const [gaps, cut] of Object.entries(one.cut)) console.log(`   ${gaps}: ${cut.length ? `cut: ${cut.join(' · ')}` : 'all whole'}`);
}
for (const [key, all] of Object.entries(Object.groupBy(reads, (one) => `${one.width}, ${one.look}, ${one.side}`))) if (new Set(all?.map((one) => one.stop.join())).size !== 1) wrong.push(`${key}: Stop moves`);
for (const one of reads) if (one.over > 0) wrong.push(`${one.width} ${one.side} ${one.time}: the row runs over`);
for (const one of wrong) console.log(`WRONG ${one}`);

const browser = await chromium.launch().catch(() => undefined);
if (browser) for (const width of Object.keys(windows)) {
	const page = await browser.newPage({ viewport: { width: 100, height: 100 }, deviceScaleFactor: 2 });
	const img = (look: string, side: string, time: string) => { try { return `<figure style="margin:0"><figcaption>${side} · ${time}</figcaption><img style="width:${width === '1280' ? 512 : 288}px" src="data:image/png;base64,${readFileSync(join(out, 'clock', `${width}-${look}-${side}-${time.replaceAll(':', '-')}-${engine}.png`)).toString('base64')}"></figure>`; } catch { return '<p>none</p>'; } };
	const rows = ['light', 'dark'].flatMap((look) => ['before', 'after'].flatMap((side) => Object.keys(times).map((time) => img(look, side, time)))).join('');
	await page.setContent(`<body style="margin:8px;display:inline-grid;grid-template-columns:repeat(4,auto);gap:12px;font:12px sans-serif;background:#ccc">${rows}`);
	await page.waitForTimeout(150);
	await page.locator('body').screenshot({ path: join(out, `clock-${width}-${engine}.png`) });
	await page.close();
}
await browser?.close();
console.log(wrong.length ? `\n${wrong.length} went wrong` : '\nAll as it should be');
if (wrong.length) process.exitCode = 1;
await quit();
