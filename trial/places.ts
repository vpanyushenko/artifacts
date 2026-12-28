// Where a comment's box stands, before and after, step by step: each part of the page, at each size, as it's
// written in, answered, dragged beside the divider, zoomed past an edge and with a tablet's keyboard up.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, fill, inside, isSafari, middle, open, out, quit, run, widths } from './app.ts';

const engine = process.env.BROWSER || 'chromium';
mkdirSync(join(out, 'places'), { recursive: true });
widths.low = { viewport: { width: 1280, height: 540 } };
widths.upright = { viewport: { width: 820, height: 1180 } };
const parts = { name: 'h1', change: '#change', second: 'li:nth-child(2) h2', fifth: 'li:nth-child(5) [aria-label^="Add"]', pay: '#pay' } as const;
type Part = keyof typeof parts;
const wide = (n: number) => 'Say how many are left of it, and gray it out once there are none. '.repeat(n).trim();
const made = (ago: number) => new Date(Date.now() - ago * 60_000).toISOString();
/** A long talk on each part. */
function talk(data: string) {
	const answer = (says: string) => ({ says, done: true, step: 3 });
	const size = { name: 'phone', width: 390, height: 844 };
	const place = { x: 20, y: 60, width: 130, height: 48 };
	const all = Object.entries(parts).map(([id, selector], at) => ({
		id: `comment-${id}`, words: `${id}: ${wide(2)}`, made: made(50 - at), version: 'A', step: 3, size, place,
		on: [{ name: id, selector, tag: { name: 'h1', second: 'h2' }[id] ?? 'button', text: '' }],
		sent: { in: 'turn-two', begun: true }, answer: answer(wide(2)),
		replies: [1, 2, 3].map((n) => ({ id: `reply-${id}-${n}`, words: `${n}. ${id}: ${wide(1)}`, made: made(40 - at - n), sent: { in: 'turn-three', begun: true }, answer: answer(wide(1)) })),
	}));
	writeFileSync(join(data, 'prototypes/order/comments.json'), JSON.stringify(all));
}
type Box = [number, number, number, number];
type Now = { step: string; box?: Box; part?: Box; stage: Box; isCut?: boolean };
async function read(page: Page, step: string, part: Part): Promise<Now> {
	const now = await page.evaluate(() => {
		const of = (one: Element | null | undefined): [number, number, number, number] | undefined => { if (!one) return; const { x, y, width, height } = one.getBoundingClientRect(); const round = (n: number) => Math.round(n * 10) / 10; return [round(x), round(y), round(width), round(height)]; };
		const its = [...document.querySelectorAll('[role="dialog"][data-tg-popover-surface]')].find((one) => /comment/i.test(one.getAttribute('aria-label') ?? ''));
		return { box: of(its), stage: of(document.querySelector('.stage')) ?? ([0, 0, 0, 0] as [number, number, number, number]), isCut: its && its.scrollHeight > its.clientHeight + 1 };
	});
	const at = await middle(page, parts[part]).catch(() => undefined);
	return { step, ...now, part: at && ([at.box.x, at.box.y, at.box.width, at.box.height].map((n) => Math.round(n * 10) / 10) as Box) };
}
const field = (page: Page) => page.getByRole('textbox', { name: /^Your (comment|reply)$/ });
const still = (page: Page, ms = 260) => page.waitForTimeout(ms);
type What = 'new' | 'note' | 'reply';
async function begin(page: Page, part: Part, what: What, isTouch: boolean) {
	await inside(page).locator(parts[part]).first().evaluate((node) => { const { top, bottom } = node.getBoundingClientRect(); if (top < 0 || bottom > innerHeight - 70) node.scrollIntoView({ block: 'center', behavior: 'instant' }); });
	await page.waitForTimeout(300);
	if (what === 'new') {
		const { x, y } = await middle(page, parts[part]);
		if (isTouch) await page.touchscreen.tap(x, y);
		else { await page.mouse.move(x - 3, y); await page.mouse.click(x, y); }
		await field(page).waitFor();
	} else {
		await page.locator('.ground').getByRole('button', { name: new RegExp(`^Comment.*${part}: `) }).first().evaluate((node) => (node as HTMLElement).click());
		const note = page.getByRole('dialog', { name: 'Comment' });
		await note.waitFor();
		if (what === 'reply') { await note.getByRole('button', { name: 'Reply', exact: true }).click(); await field(page).waitFor(); }
	}
	await still(page, 500);
}
type Does = (page: Page, scene: Scene, note: (step: string) => Promise<Now>, isTouch: boolean) => Promise<unknown>;
type Scene = { size: string; part: Part; what: What; does: keyof typeof doings; at?: string };
/** Drags the divider by so many steps, and reads at each. */
async function drag(page: Page, note: (step: string) => Promise<Now>, steps: number[]) {
	const divider = await page.getByRole('separator', { name: 'Resize the chat' }).boundingBox();
	if (!divider) throw new Error('No divider');
	const [x, y] = [divider.x + divider.width / 2, divider.y + divider.height * 0.7];
	await page.mouse.move(x, y);
	await page.mouse.down();
	let last = 0;
	for (const to of steps) {
		for (let n = 1; n <= 4; n++) await page.mouse.move(x + last + ((to - last) * n) / 4, y);
		last = to;
		await still(page);
		await note(`divider ${to}`);
	}
	await page.mouse.up();
	await still(page);
	await note('let go');
}
async function zoom(page: Page, at: { x: number; y: number }, turns = 8) {
	await page.mouse.move(at.x, at.y);
	await page.keyboard.down('Control');
	for (let n = 0; n < turns; n++) { await page.mouse.wheel(0, -30); await page.waitForTimeout(30); }
	await page.keyboard.up('Control');
	await still(page, 500);
}
const doings: Record<'still' | 'divider' | 'zoom' | 'keyboard' | 'above' | 'window', Does> = {
	still: async (page, { what }, note) => {
		await note('open');
		if (what === 'note') return;
		for (const n of [1, 2, 4, 1]) { await field(page).fill(wide(n)); await still(page); await note(`${n} times the words`); }
	},
	divider: async (page, { what }, note) => {
		if (what !== 'note') await field(page).fill(wide(1));
		await note('open');
		await drag(page, note, [-60, -140, -220, -60, 80, 200, 320, 0]);
	},
	// Zoomed in on the corner across from it, the part is behind an edge.
	zoom: async (page, { what, part }, note) => {
		if (what !== 'note') await field(page).fill(wide(1));
		const [x, y, width, height] = (await note('open')).stage;
		const isLeft = part !== 'change' && part !== 'pay' && part !== 'fifth';
		const isTop = part === 'name' || part === 'change';
		await zoom(page, { x: isLeft ? x + width - 30 : x + 30, y: isTop ? y + height - 60 : y + 40 });
		await note('zoomed past it');
		await drag(page, note, [-60, -140, 80, 200, 0]);
	},
	// All at once, as a window that's snapped to another size.
	window: async (page, { what }, note) => {
		if (what !== 'note') await field(page).fill(wide(1));
		const was = page.viewportSize() ?? { width: 1280, height: 800 };
		await note('open');
		for (const [width, height] of [[was.width - 260, was.height], [was.width - 480, was.height], [was.width, was.height], [was.width, was.height - 300], [was.width - 300, was.height - 200], [was.width, was.height]] as const) {
			await page.setViewportSize({ width, height });
			await still(page, 400);
			await note(`the window ${width}×${height}`);
		}
	},
	// Zoomed in on the foot, so the part is far above the area's top. The keyboard then slides the page down.
	above: async (page, { what }, note) => {
		const up = (keys: number) => page.evaluate((keys) => { (window as never as { keys: number }).keys = keys; visualViewport?.dispatchEvent(new Event('resize')); }, keys);
		if (what !== 'note') await field(page).fill(wide(1));
		const [x, y, width, height] = (await note('open')).stage;
		await zoom(page, { x: x + width / 2, y: y + height - 40 }, 14);
		await note('zoomed past it');
		for (const keys of [420, 0, 420]) {
			await up(keys);
			await still(page, 600);
			await note(keys ? 'keyboard up' : 'keyboard down');
		}
	},
	keyboard: async (page, { what }, note) => {
		const up = (keys: number) => page.evaluate((keys) => { (window as never as { keys: number }).keys = keys; visualViewport?.dispatchEvent(new Event('resize')); }, keys);
		await note('open');
		await up(420);
		await still(page, 500);
		await note('keyboard up');
		if (what !== 'note') for (const n of [1, 3]) { await field(page).fill(wide(n)); await still(page); await note(`keyboard up, ${n} times the words`); }
		await up(0);
		await still(page, 500);
		await note('keyboard down');
	},
};
const names = Object.keys(parts) as Part[];
const tablet = isSafari ? 'upright' : 'tablet';
const scenes: Scene[] = [
	...['desktop', 'narrow', 'low', 'tablet'].flatMap((size) => names.flatMap((part) => (['new', 'note', 'reply'] as const).map((what): Scene => ({ size, part, what, does: 'still' })))),
	...['desktop', 'narrow', 'low', 'tablet'].flatMap((size) => names.flatMap((part) => (['new', 'note'] as const).map((what): Scene => ({ size, part, what, does: 'divider' })))),
	...['desktop', 'low', tablet].flatMap((size) => names.flatMap((part) => (['new', 'note'] as const).map((what): Scene => ({ size, part, what, does: 'zoom' })))),
	...names.flatMap((part) => (['new', 'reply'] as const).map((what): Scene => ({ size: 'tablet', part, what, does: 'keyboard' }))),
	...(['name', 'change', 'second'] as const).flatMap((part) => (['new', 'note', 'reply'] as const).map((what): Scene => ({ size: tablet, part, what, does: 'above' }))),
	...names.flatMap((part) => (['new', 'note'] as const).map((what): Scene => ({ size: 'desktop', part, what, does: 'window' }))),
];
const [part = 0, share = 1] = (process.env.PART ?? '0/1').split('/').map(Number);
const only = new RegExp(process.env.ONLY || '.');
const nameOf = ({ size, part, what, does }: Scene) => `${does}, ${size}, ${what} on ${part}`;
const picked = scenes.filter((one) => only.test(nameOf(one))).filter((_, at) => at % share === part);
const seen: Record<string, Record<'before' | 'after', Now[]>> = {};
const wrong: string[] = [];
await all(picked.flatMap((scene, at) => (['before', 'after'] as const).map((side) => async () => {
	const name = nameOf(scene);
	const data = join(out, `data-${side}-${part}-${at}`);
	mkdirSync(data, { recursive: true });
	fill(data, 'one');
	talk(data);
	writeFileSync(join(data, 'server.json'), JSON.stringify({ told: true }));
	const app = await run('one', { code: side === 'before' ? '../before' : '.', data, isFilled: true });
	const page = await open(app, '/', { ...widths[scene.size] });
	if (scene.does === 'keyboard' || scene.does === 'above') {
		await page.addInitScript(() => {
			if (window !== top) return;
			const fake = new EventTarget();
			const its = { offsetLeft: () => 0, offsetTop: () => 0, scale: () => 1, width: () => innerWidth, height: () => innerHeight - ((window as never as { keys?: number }).keys ?? 0) };
			for (const [name, get] of Object.entries(its)) Object.defineProperty(fake, name, { get });
			Object.defineProperty(window, 'visualViewport', { value: fake });
		});
		await page.reload();
	}
	const all: Now[] = [];
	const note = async (step: string) => { const now = await read(page, step, scene.part); all.push(now); return now; };
	try {
		await inside(page).locator('h1').first().waitFor();
		await page.waitForTimeout(500);
		const isTouch = scene.size === 'tablet';
		await begin(page, scene.part, scene.what, isTouch);
		await doings[scene.does](page, scene, note, isTouch);
		await page.screenshot({ path: join(out, 'places', `${name.replace(/\W+/g, '-')}-${engine}-${side}.png`) });
	} catch (error) {
		wrong.push(`${side} ${name}: ${(error as Error).message.split('\n')[0]}`);
	}
	(seen[name] ??= { before: [], after: [] })[side] = all;
	await page.context().close().catch(() => undefined);
	await app.stop();
})), 4);

const inArea = ({ box, stage, step }: Now, isTyping: boolean) => {
	if (!box) return 'it is gone';
	const bottom = Math.min(stage[1] + stage[3], isTyping && step.startsWith('keyboard up') ? 1180 - 420 : Infinity);
	const [left, top, right, foot] = [box[0] - stage[0], box[1] - stage[1], stage[0] + stage[2] - box[0] - box[2], bottom - box[1] - box[3]];
	return Math.min(left, top, right, foot) < 7.4 ? `it is ${[left, top, right, foot].map((n) => Math.round(n * 10) / 10).join(', ')} from the area's edges` : '';
};
let [same, moved] = [0, 0];
const said: string[] = [];
for (const [name, { before, after }] of Object.entries(seen).sort(([a], [b]) => a.localeCompare(b))) {
	for (const [at, now] of after.entries()) {
		if (name.startsWith('above')) said.push(`ABOVE ${name}, ${now.step}: before ${before[at]?.box ?? 'gone'}, after ${now.box ?? 'gone'}; part ${now.part}, stage ${now.stage}`);
		const off = inArea(now, /^(keyboard|above)/.test(name));
		if (off) said.push(`OUT   ${name}, ${now.step}: ${off}; before: ${before[at] ? inArea(before[at], /^(keyboard|above)/.test(name)) || 'inside' : 'none'}`);
		const was = before[at];
		if (!was?.box || !now.box) { if (!was?.box && now.box) said.push(`STAYS ${name}, ${now.step}: gone before`); else if (was?.box && !now.box) said.push(`GONE  ${name}, ${now.step}: before ${was?.box}, after ${now.box}`); continue; }
		const by = now.box.map((n, i) => Math.round((n - (was.box?.[i] ?? 0)) * 10) / 10);
		if (by.every((n) => Math.abs(n) <= 1) && was.isCut === now.isCut) same++;
		else { moved++; said.push(`MOVED ${name}, ${now.step}: by ${by.join(', ')}${was.isCut || now.isCut ? `, scrolls ${was.isCut} → ${now.isCut}` : ''}; box ${now.box}, part ${now.part}, stage ${now.stage}`); }
	}
	if (before.length !== after.length) said.push(`STEPS ${name}: ${before.length} before, ${after.length} after`);
}
writeFileSync(join(out, `places-${engine}-${part}.json`), JSON.stringify(seen));
console.log(said.join('\n'));
for (const one of wrong) console.log(`WRONG ${one}`);
console.log(`\n${picked.length} scenes in ${engine}: ${same} places as before, ${moved} moved, ${said.filter((one) => one.startsWith('OUT')).length} out, ${wrong.length} went wrong`);
void readFileSync;
if (wrong.length || said.some((one) => /^(OUT|GONE|STEPS)/.test(one))) process.exitCode = 1;
await quit();
