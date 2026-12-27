// Pictures before and after, light and dark, and all four side by side on sheets to look at.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { all, button, fill, inside, type Kind, middle, open, out, quit, type Running, run, settled, widths } from './app.ts';

const field = (page: Page) => page.getByRole('textbox', { name: /^Your (comment|reply)$/ });
const says = 'It opens on the map, with no prices to make bigger. The list under it has only the names, and each opens a page of its own with its price, which is that size already. Say where you want one, beside each name or on the map, and it goes in at the size the others have.';
const limit = { says: 'Claude Code reached its limit. It resets at 4 AM.' };
const last = (data: string, change: object) => {
	const file = join(data, 'prototypes/order/chat.json');
	const chat = JSON.parse(readFileSync(file, 'utf8'));
	Object.assign(chat.turns.at(-1), change);
	writeFileSync(file, JSON.stringify(chat));
};
const long = (data: string) => last(data, { ask: 'Make the prices bigger in all three', said: [], made: [], state: 'failed', same: [{ version: 'A', step: 1, says }, { version: 'B', step: 3, says }], left: ['C'], problem: limit });
const short = (data: string) => last(data, { ask: 'Round the corners more', said: [], made: [], state: 'failed', problem: limit });
const same = (data: string) => last(data, { ask: 'Make the prices bigger in A', said: [], made: [], state: 'done', same: [{ version: 'A', step: 1, says: 'The prices are that size already.' }] });
const signedOut = (data: string) => last(data, { ask: 'Round the corners more', said: [], made: [], state: 'failed', problem: { says: 'Claude Code isn’t signed in.', command: 'claude auth login' } });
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
const there = async (page: Page) => {
	await page.getByRole('status').filter({ hasText: /Claude Code|Nothing|already/ }).first().waitFor();
};
const told = async (page: Page) => {
	const { x, y } = await middle(page, '#change');
	if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) await page.touchscreen.tap(x, y);
	else await page.mouse.click(x, y);
	await field(page).waitFor();
	await page.waitForTimeout(500);
	await field(page).fill('Say when it’s ready');
	await field(page).press('Enter');
	await page.getByText('Comments send themselves').waitFor();
};
const work = (words: string) => async (page: Page) => {
	await page.getByRole('textbox', { name: /^Message to/ }).fill(words);
	await page.keyboard.press('Enter');
	await button(page, 'Stop').waitFor();
	await page.waitForTimeout(5200);
};
const scenes: Record<string, Scene> = {
	'notice-long': { kind: 'three', path: '/open/order', sizes: ['desktop', 'between', 'phone', 'small'], before: long, ready: there },
	'notice-short': { path: '/open/order', sizes: ['desktop', 'phone'], before: short, ready: there },
	'notice-same': { kind: 'three', path: '/open/order', sizes: ['desktop', 'phone'], before: same, ready: there },
	'notice-command': { path: '/open/order', sizes: ['desktop', 'phone'], before: signedOut, ready: there },
	'notice-first': { path: '/open/order', sizes: ['desktop', 'phone'], knows: false, ready: told },
	working: { sizes: ['desktop', 'narrow'], ready: work('Make the prices bigger very slowly') },
	'working-three': { kind: 'three', sizes: ['narrow'], ready: work('Make the prices bigger in all three very slowly') },
};
for (const [name, css] of Object.entries(under)) {
	scenes[`notice-on-${name}`] = { path: '/open/order', sizes: ['desktop'], before: (data) => { short(data); paint('3.html', css)(data); }, ready: there };
}

const only = new RegExp(process.env.ONLY || '.');
const looks = ['light', 'dark'] as const;
const sides = ['before', 'after'] as const;
mkdirSync(join(out, 'sheets'), { recursive: true });
const picked = Object.entries(scenes).filter(([name]) => only.test(name)).flatMap(([name, scene]) => scene.sizes.map((size) => ({ name, size, scene })));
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
