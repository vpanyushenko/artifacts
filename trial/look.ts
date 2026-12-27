// Pictures before and after, light and dark, and all four side by side on sheets to look at.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { all, button, fill, inside, type Kind, open, out, quit, type Running, run, settled, widths } from './app.ts';
import { comment, fail, notice, signOut, words } from './fail.ts';

const paint = (file: string, css: string) => (data: string) => {
	const path = join(data, 'prototypes/order/versions', file);
	writeFileSync(path, readFileSync(path, 'utf8').replace('</style>', `${css}</style>`));
};
const under = {
	dark: 'body,h1,h2,footer{background:#101012;color:#f4f4f5}small{color:#a1a1aa}footer{border-color:#333}',
	amber: 'body,footer{background:#fff8e1}',
	blue: 'body,footer{background:#eff6ff}',
	busy: 'body{background:repeating-linear-gradient(45deg,#f43f5e 0 14px,#fbbf24 14px 28px,#0ea5e9 28px 42px)}',
};
type Scene = { kind?: Kind; path?: string; sizes: string[]; knows?: boolean; before?: (data: string) => void; ready?: (page: Page, app: Running) => Promise<unknown> };
const work = (words: string, ms = 5200) => async (page: Page) => {
	await page.getByRole('textbox', { name: /^Message to/ }).fill(words);
	await page.keyboard.press('Enter');
	await button(page, 'Stop').waitFor();
	await page.waitForTimeout(ms);
};
const scenes: Record<string, Scene> = {
	'notice-longer': { kind: 'three', path: '/open/order', sizes: ['between', 'phone', 'small'], ready: (page) => fail(page, words.longer) },
	'notice-long': { kind: 'three', path: '/open/order', sizes: ['desktop'], ready: (page) => fail(page, words.long) },
	'notice-short': { path: '/open/order', sizes: ['desktop', 'phone'], ready: (page) => fail(page, words.short) },
	'notice-same': { kind: 'three', path: '/open/order', sizes: ['desktop', 'phone'], ready: (page) => fail(page, words.same) },
	'notice-command': { path: '/open/order', sizes: ['desktop', 'phone'], before: signOut, ready: (page) => fail(page, words.signedOut) },
	'notice-first': { path: '/open/order', sizes: ['desktop', 'phone'], knows: false, ready: async (page) => { await comment(page, words.signedOut); await notice(page).waitFor(); } },
	working: { sizes: ['desktop', 'narrow'], ready: work('Make the prices bigger very slowly') },
	'working-three': { kind: 'three', sizes: ['narrow'], ready: work('Make the prices bigger in all three very slowly', 14_000) },
};
for (const [name, css] of Object.entries(under)) {
	scenes[`notice-on-${name}`] = { path: '/open/order', sizes: ['desktop'], before: paint('3.html', css), ready: (page) => fail(page, words.short) };
}

const only = new RegExp(process.env.ONLY || '.');
const looks = ['light', 'dark'] as const;
const sides = ['before', 'after'] as const;
mkdirSync(join(out, 'sheets'), { recursive: true });
const [part = 0, parts = 1] = (process.env.PART ?? '0/1').split('/').map(Number);
const picked = Object.entries(scenes).filter(([name]) => only.test(name)).flatMap(([name, scene]) => scene.sizes.map((size) => ({ name, size, scene }))).filter((_, at) => at % parts === part);
const lines: string[] = [];
const jobs = picked.flatMap(({ name, size, scene: { kind = 'one', path = '/', knows = true, before, ready } }) => looks.flatMap((colorScheme) => sides.map((side) => async () => {
	const what = `${name}-${size}-${colorScheme}-${side}`;
	const data = join(out, `data-${what}`);
	mkdirSync(data, { recursive: true });
	fill(data, kind);
	writeFileSync(join(data, 'server.json'), JSON.stringify({ told: knows }));
	before?.(data);
	const app = await run(kind, { code: side === 'before' ? '../before' : '.', data, isFilled: true });
	const page = await open(app, path, { ...widths[size], deviceScaleFactor: 2, colorScheme });
	await settled(page);
	await inside(page).locator('h1').first().waitFor();
	await page.waitForTimeout(300);
	await ready?.(page, app).catch((error) => lines.push(`WRONG ${what}: ${(error as Error).message.split('\n')[0]}`));
	await page.mouse.move(2, 2);
	await page.waitForTimeout(400);
	await page.screenshot({ path: join(out, `${what}.png`) });
	// What the chat says beside its clock, and whether there's room for all of it.
	const label = page.locator('[role="status"][aria-label^="Claude"]').first();
	if (name.startsWith('working') && (await label.count())) {
		const said = await label.evaluate((node) => {
			const words = node.querySelector<HTMLElement>('.truncate');
			const row = node.parentElement?.parentElement;
			const time = row?.querySelector<HTMLElement>('.tabular-nums');
			const room = words && words.scrollWidth > words.clientWidth ? `cut, ${words.clientWidth} of ${words.scrollWidth}` : 'whole';
			return `“${words?.textContent}” ${room}, the row ${row?.clientWidth}, the time “${time?.innerText.trim()}” ${Math.round(time?.getBoundingClientRect().width ?? 0)}`;
		});
		lines.push(`${what}: ${said}`);
		// The same for each thing it can say there.
		const each = await label.evaluate((node) => {
			const words = node.querySelector<HTMLElement>('.truncate');
			if (!words) return '';
			const says = ['is thinking', 'is working', 'is reading the page', 'is reading the pages', 'is writing the page', 'is writing B, 2 of 3', 'is changing B, 2 of 3', 'is making B, 2 of 3', 'got no answer, and is trying again'];
			return ['Claude Code', 'Codex'].flatMap((name) => says.map((one) => {
				words.textContent = `${name} ${one}`;
				return `${name} ${one}: ${words.scrollWidth > words.clientWidth ? `CUT at ${words.clientWidth} of ${words.scrollWidth}` : 'whole'}`;
			})).join('\n   ');
		});
		if (colorScheme === 'light') lines.push(`${what} each:\n   ${each}`);
	}
	await page.context().close();
	await app.stop();
})));
await all(jobs, 6);

const browser = await chromium.launch();
await all(picked.map(({ name, size }) => async () => {
	const page = await browser.newPage({ viewport: { width: 100, height: 100 } });
	const wide = /phone|small/.test(size) ? 390 : 800;
	const img = (look: string, side: string) => `<figure style="margin:0"><figcaption>${name} ${size} · ${look} · ${side}</figcaption><img style="width:${wide}px" src="data:image/png;base64,${readFileSync(join(out, `${name}-${size}-${look}-${side}.png`)).toString('base64')}"></figure>`;
	const four = looks.flatMap((look) => sides.map((side) => img(look, side))).join('');
	await page.setContent(`<body style="margin:8px;display:inline-grid;grid-template-columns:repeat(${wide === 390 ? 4 : 2},auto);gap:12px;font:12px sans-serif;background:#ccc">${four}`);
	await page.waitForTimeout(150);
	await page.locator('body').screenshot({ path: join(out, 'sheets', `${name}-${size}.png`) });
	await page.close();
}), 4);
console.log(lines.sort().join('\n'));
await browser.close();
await quit();
