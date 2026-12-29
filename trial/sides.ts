// What #28 asks to be tried: where a comment's box stands, on the code before and after, in one browser.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, button, fill, inside, isSafari, type Kind, middle, open, out, pickSize, quit, run, type Running, widths } from './app.ts';

const engine = process.env.BROWSER || 'chromium';
mkdirSync(join(out, 'pics'), { recursive: true });
Object.assign(widths, { low: { viewport: { width: 1280, height: 540 } }, lower: { viewport: { width: 1280, height: 420 } }, short: { viewport: { width: 1180, height: 480 }, hasTouch: true, isMobile: true }, flat: { viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true }, upright: { viewport: { width: 820, height: 1180 } }, dense: { ...widths.phone, deviceScaleFactor: 3 } });
const parts = { name: 'h1', change: '#change', second: 'li:nth-child(2) h2', fourth: 'li:nth-child(4) h2', sixth: 'li:nth-child(6) h2', pay: '#pay' } as const;
type Part = keyof typeof parts;
const wide = (n: number) => 'Say how many are left of it, and gray it out once there are none. '.repeat(n).trim();
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
/** A talk on each part, with so many replies. */
function talk(data: string, replies: number, wordy = false) {
	const answer = (says: string) => ({ says, done: true, step: 3 });
	const list = Object.entries(parts).map(([id, selector], at) => ({
		id: `comment-${id}`, words: `${id}: ${replies ? wide(2) : 'Say how many are left'}`, made: ago(50 - at), version: 'A', step: 3,
		size: { name: 'phone', width: 390, height: 844 }, place: { x: 20, y: 60, width: 130, height: 48 },
		on: [{ name: id, selector, tag: selector.startsWith('#') ? 'button' : selector === 'h1' ? 'h1' : 'h2', text: '' }],
		sent: { in: 'turn-two', begun: true }, answer: answer(replies ? wide(2) : 'It says so now.'),
		replies: Array.from({ length: replies }, (_, n) => ({ id: `reply-${id}-${n}`, words: `${n + 1}. ${id}: ${wide(wordy && n === replies - 1 ? 5 : 1)}`, made: ago(40 - at - n), sent: { in: 'turn-three', begun: true }, answer: answer(wide(1)) })),
	}));
	writeFileSync(join(data, 'prototypes/order/comments.json'), JSON.stringify(list));
}

type Ways = { most: (one: Element) => number; fromEnd: (one: Element) => number; put: (one: Element, top: number) => void };
/** How far what scrolls is from its end, and puts it so far from its top, whichever of them it's laid out from. */
const ways = () => {
	const its = window as never as Ways;
	const isBack = (one: Element) => getComputedStyle(one).flexDirection === 'column-reverse';
	its.most = (one) => (getComputedStyle(one).overflowY === 'hidden' ? 0 : one.scrollHeight - one.clientHeight);
	its.fromEnd = (one) => (isBack(one) ? -one.scrollTop : its.most(one) - one.scrollTop);
	its.put = (one, top) => { one.scrollTop = isBack(one) ? Math.min(0, top - its.most(one)) : top; };
};
type Box = { x: number; y: number; width: number; height: number };
type Now = { touch?: boolean; box?: Box; stage: Box; part?: Box; all: number; keys: number; high: number; words?: string; line?: number; caret?: number; arrow?: boolean; focused: boolean; by: number; page: number };
const round = (n: number) => Math.round(n * 10) / 10;
const field = (page: Page) => page.getByRole('textbox', { name: /^Your (comment|reply)$/ });
const popover = (page: Page) => page.getByRole('dialog', { name: /^(New comment|Comment)$/ });
const still = (page: Page, ms = 300) => page.waitForTimeout(ms);
/** Once what changed has been drawn, however slow the machine is at that. */
const drawn = async (page: Page) => { await page.evaluate(() => new Promise<void>((done) => { let left = 4; const next = () => (left-- ? requestAnimationFrame(next) : done()); next(); })); await still(page, 300); };
async function read(page: Page, part?: Part): Promise<Now> {
	const now = await page.evaluate(() => {
		const of = (one?: Element | null) => { if (!one) return; const { x, y, width, height } = one.getBoundingClientRect(); return { x, y, width, height }; };
		const its = [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-tg-popover-surface], .sheet')].find((one) => /comment/i.test(one.getAttribute('aria-label') ?? ''));
		const keys = (window as never as { keys?: number }).keys ?? 0;
		const area = its?.querySelector('textarea');
		const said = its?.querySelector('.same span');
		const lines = its?.querySelector('.lines');
		let [line, caret]: (number | undefined)[] = [];
		if (its && said && lines) {
			// How much of the last line written is in sight, of 1.
			// One a line: Chromium gives a break one of its own.
			const rows = [...said.getClientRects()].filter((one, at, all) => !at || one.top > (all[at - 1]?.top ?? 0) + 5);
			const [a, b] = [its.getBoundingClientRect(), lines.getBoundingClientRect()];
			const inSight = (one?: DOMRect) => one && Math.max(0, Math.min(one.bottom, a.bottom, b.bottom, innerHeight - keys) - Math.max(one.top, a.top, b.top)) / one.height;
			line = inSight(rows.at(-1));
			if (area) caret = inSight(rows[area.value.slice(0, area.selectionStart).split("\n").length - 1]);
		}
		const save = its?.querySelector('.save button');
		let arrow: boolean | undefined;
		if (save) { const { left, top, width, height } = save.getBoundingClientRect(); const at = document.elementFromPoint(left + width / 2, top + height / 2); const { top: from = 0, bottom: to = 0 } = its?.getBoundingClientRect() ?? {}; arrow = Boolean(at && save.contains(at)) && top >= from - 1 && top + height <= Math.min(to + 1, innerHeight - keys); }
		return { touch: matchMedia('(pointer: coarse)').matches, box: of(its), stage: of(document.querySelector('.stage'))!, all: its?.scrollHeight ?? 0, keys, high: innerHeight, words: area?.value, line, caret, arrow, focused: Boolean(area) && document.activeElement === area, by: its?.scrollTop ?? 0, page: scrollY };
	});
	const at = part && (await middle(page, parts[part]).catch(() => undefined));
	return { ...now, ...(at && { part: at.box }) };
}
const show = (box?: Box) => (box ? `${round(box.width)}×${round(box.height)} at ${round(box.x)},${round(box.y)}` : 'none');
const footOf = ({ stage, high, keys }: Now) => Math.min(stage.y + stage.height, high - keys);
/** Beside its part or on it, as it's drawn. */
function sideOf({ box, part }: Now) {
	if (!box) return 'gone';
	if (!part) return 'its part is gone';
	if (box.y >= part.y + part.height) return 'under';
	return box.y + box.height <= part.y ? 'over' : 'on';
}
const isWhole = ({ box, all }: Now) => Boolean(box && all <= Math.ceil(box.height) + 1);
const says = (now: Now) => `${sideOf(now)}, ${isWhole(now) ? 'whole' : `scrolls ${now.all}`}, ${show(now.box)}; part ${show(now.part)}; area ${show(now.stage)}${now.keys ? ` less ${now.keys}` : ''}${now.line === undefined ? '' : `; the line ${Math.round(now.line * 100)}%, the arrow ${now.arrow ? 'in sight' : 'OUT OF SIGHT'}`}`;
/** Where the kit is to have it, as it opens. */
function due(now: Now, isNew: boolean) {
	if (!now.part) return 'nowhere';
	const [top, bottom] = [now.stage.y, footOf(now)];
	let [first, last] = [now.part.y, now.part.y + now.part.height];
	if (isNew) { if (first - top >= 26) first -= 24; else last += 24; }
	const below = bottom - Math.max(last + 2, top) - 16;
	const above = Math.min(first - 2, bottom) - top - 16;
	const side = Math.max(now.all, now.words === undefined ? 0 : now.touch ? 200 : 148) <= below || below >= above ? 'under' : 'over';
	const room = side === 'under' ? below : above;
	return room < Math.min(now.all, 192) / 2 ? 'on' : side;
}

type Kit = { page: Page; app: Running; side: 'before' | 'was' | 'after'; tell: (what: string) => void; shot: (name?: string, clip?: Box) => Promise<void>; check: (is: unknown, what: string) => void };
type More = { size?: string; wordy?: boolean; kind?: Kind; path?: string; replies?: number; keys?: boolean; late?: boolean; long?: boolean; dark?: boolean };
const tries: ({ group: string; name: string; does: (kit: Kit) => Promise<unknown> } & More)[] = [];
const attempt = (group: string, name: string, more: More, does: (kit: Kit) => Promise<unknown>) => tries.push({ group, name, does, ...more });

/** Whether it's inside the area, as far from its edges as the kit keeps. */
function inArea({ check }: Kit, now: Now, when: string) {
	if (!now.box) return check(false, `${when}: it is gone`);
	const { box, stage } = now;
	const far = [box.x - stage.x, box.y - stage.y, stage.x + stage.width - box.x - box.width, footOf(now) - box.y - box.height].map(round);
	check(Math.min(...far) >= 7.4, `${when}: it is ${far.join(', ')} from the area's edges`);
}
/** Scrolls the prototype till the part's top is this far under the area's, as near as it goes. */
async function putAt(page: Page, part: Part, y: number) {
	const [at, { stage }] = [await middle(page, parts[part]), await read(page)];
	await inside(page).locator('html').evaluate((_, by) => { scrollBy({ top: by, behavior: 'instant' }); }, at.box.y - stage.y - y);
	await still(page, 250);
}
const isTouch = (page: Page) => page.evaluate(() => matchMedia('(pointer: coarse)').matches);
async function begin(page: Page, part: Part, words?: string) {
	const { x, y } = await middle(page, parts[part]);
	if (await isTouch(page)) await page.touchscreen.tap(x, y);
	else { await page.mouse.move(x - 3, y); await page.mouse.click(x, y); }
	await field(page).waitFor();
	if (words) await field(page).fill(words);
	await still(page, 450);
}
const pinOf = (page: Page, part: Part) => page.locator('.ground').getByRole('button', { name: new RegExp(`^Comment.*${part}: `) }).first();
async function note(page: Page, part: Part) {
	await pinOf(page, part).evaluate((node) => (node as HTMLElement).click());
	await popover(page).or(page.locator('.sheet[aria-label="Comment"]')).first().waitFor();
	await still(page, 450);
}
async function reply(page: Page) {
	await page.getByRole('button', { name: 'Reply', exact: true }).first().evaluate((node) => (node as HTMLElement).click());
	await field(page).waitFor();
	await still(page, 350);
}
/** As a tablet's keyboard comes up: the window stays, and what's in sight of it gets shorter. */
async function keyboard(page: Page, keys: number) {
	await page.evaluate((keys) => { (window as never as { keys: number }).keys = keys; visualViewport?.dispatchEvent(new Event('resize')); }, keys);
	await drawn(page);
	await still(page, 500);
}
/** Notes each new place the box is drawn at, frame by frame. */
const watch = (page: Page) => page.evaluate(() => {
	const its = window as never as { places: string[]; stopWatching: () => void };
	its.places = [];
	let frame = 0;
	const look = () => {
		const one = [...document.querySelectorAll('[role="dialog"][data-tg-popover-surface]')].find((one) => /comment/i.test(one.getAttribute('aria-label') ?? ''));
		const { opacity, visibility } = one ? getComputedStyle(one) : { opacity: '0', visibility: 'hidden' };
		const { x, y, height } = one?.getBoundingClientRect() ?? { x: 0, y: 0, height: 0 };
		const now = !one ? 'none' : opacity === '0' || visibility === 'hidden' ? 'unseen' : `${Math.round(x)},${Math.round(y)}+${Math.round(height)}`;
		if (its.places.at(-1) !== now) its.places.push(now);
		frame = requestAnimationFrame(look);
	};
	look();
	its.stopWatching = () => cancelAnimationFrame(frame);
});
const watched = (page: Page) => page.evaluate(() => { const its = window as never as { places: string[]; stopWatching: () => void }; its.stopWatching(); return its.places; });
const some = (places: string[]) => (places.length > 14 ? [...places.slice(0, 7), `… ${places.length - 14} more …`, ...places.slice(-7)] : places).join(' → ');
async function zoomPast(page: Page, at: { x: number; y: number }, isPast: () => Promise<boolean>) {
	await page.mouse.move(at.x, at.y);
	await page.keyboard.down('Control');
	for (let n = 0; n < 40 && !(await isPast()); n++) { await page.mouse.wheel(0, -30); await page.waitForTimeout(25); }
	await page.keyboard.up('Control');
	await still(page, 450);
}
async function hold(page: Page) {
	const at = await page.getByRole('separator', { name: 'Resize the chat' }).boundingBox();
	if (!at) throw new Error('No divider');
	const [x, y] = [at.x + at.width / 2, at.y + at.height * 0.8];
	await page.mouse.move(x, y);
	await page.mouse.down();
	let last = 0;
	return async (to: number) => { for (let n = 1; n <= 5; n++) await page.mouse.move(x + last + ((to - last) * n) / 5, y); last = to; await still(page); };
}

/** Its name beside its part, and the box in the area all the way there. */
async function goesAlong({ page, tell, check }: Kit, now: Now, places: string[], isNew: boolean) {
	const tops = places.map((one) => /^-?\d+,(-?\d+)\+(\d+)/.exec(one)).filter((one) => one !== null).map(([, y, h]) => [Number(y), Number(y) + Number(h)] as const);
	const over = tops.filter(([y]) => y < now.stage.y);
	const under = tops.slice(1).filter(([, end]) => end > footOf(now));
	check(!over.length, `it lay over the toolbar on the way, at ${over.map(([y]) => y).join(', ')}`);
	if (under.length) tell(`behind the keyboard on the way, to ${under.map(([, end]) => end).join(', ')}`);
	if (!isNew || !now.part || !now.box) return;
	const name = await page.locator('.marks em').first().boundingBox();
	const { part, box } = now;
	tell(`its name is at ${show(name ?? undefined)}, its part at ${show(part)}`);
	check(name && (Math.abs(name.y + name.height + 4 - part.y) < 3 || Math.abs(part.y + part.height + 5 - name.y) < 3), 'its name is not by its part');
	check(name && (name.y >= box.y + box.height || name.y + name.height <= box.y), 'its name is behind the box');
}
// --- The side it opens on.
for (const [size, places] of Object.entries({ wide: [60, 300, 430, 700], desktop: [60, 250, 330, 560], low: [60, 180, 300], lower: [60, 150, 240] })) {
	for (const y of places) attempt('sides', `a note with replies, ${size}, its part at ${y}`, { size, replies: 3 }, async (kit) => {
		const { page, tell, check, shot } = kit;
		await putAt(page, 'fourth', y);
		await note(page, 'fourth');
		const now = await read(page, 'fourth');
		tell(says(now));
		inArea(kit, now, 'open');
		check(sideOf(now) === due(now, false), `it is ${sideOf(now)}, not ${due(now, false)}`);
		await shot();
		await reply(page);
		const then = await read(page, 'fourth');
		tell(`replying: ${says(then)}`);
		inArea(kit, then, 'replying');
		check((then.line ?? 0) > 0.95 && then.arrow, 'replying: the field is not in sight');
		check(then.focused, 'replying: the field has not the keyboard');
		await page.keyboard.insertText('A word');
		await still(page, 250);
		tell(`a word typed: ${says(await read(page, 'fourth'))}`);
		await shot('reply');
	});
}
for (const y of [120, 420, 640, 900]) for (const what of ['reply', 'new'] as const) attempt('keyboard', `a tablet’s keyboard up, ${what}, its part at ${y}`, { size: 'tablet', replies: 3, keys: true, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'sixth', y);
	if (what === 'reply') { await note(page, 'sixth'); tell(`the note: ${says(await read(page, 'sixth'))}`); await reply(page); } else await begin(page, 'sixth');
	tell(`the keyboard down: ${says(await read(page, 'sixth'))}`);
	await watch(page);
	await keyboard(page, 420);
	const now = await read(page, 'sixth');
	const way = await watched(page);
	tell(`up: ${says(now)}; by way of ${some(way)}`);
	await goesAlong(kit, now, way, what === 'new');
	inArea(kit, now, 'the keyboard up');
	check((now.line ?? 0) > 0.95 && now.arrow, 'the keyboard up: the field is not in sight');
	check(sideOf(now) !== 'on' || due(now, what === 'new') === 'on', 'the keyboard up: it lies on its part');
	await field(page).fill([1, 2, 3].map((n) => `Line ${n}`).join('\n'));
	await still(page);
	const then = await read(page, 'sixth');
	tell(`three lines: ${says(then)}`);
	inArea(kit, then, 'three lines');
	check((then.line ?? 0) > 0.95 && then.arrow, 'three lines: the field is not in sight');
	await shot();
	await keyboard(page, 0);
	const last = await read(page, 'sixth');
	tell(`down again: ${says(last)}`);
	inArea(kit, last, 'down again');
	check(last.words === 'Line 1\nLine 2\nLine 3', 'its words are gone');
});

// --- Out of sight behind each edge, and the divider over it.
const edges = { left: { part: 'name', x: 1, y: 0.5 }, right: { part: 'change', x: 0, y: 0.5 }, top: { part: 'name', x: 0.5, y: 1 }, bottom: { part: 'pay', x: 0.5, y: 0 } } as const;
for (const [edge, { part, x, y }] of Object.entries(edges)) for (const what of ['new', 'note'] as const) attempt('edges', `zoomed past the ${edge} edge, ${what}`, { size: 'desktop', replies: 0 }, async (kit) => {
	const { page, tell, check, shot } = kit;
	if (what === 'new') await begin(page, part, 'Half of it'); else await note(page, part);
	const first = await read(page, part);
	const { stage } = first;
	const at = first.part ?? stage;
	tell(`at first: ${says(first)}`);
	const spot = { x: x === 0.5 ? at.x + at.width / 2 : stage.x + (x ? stage.width - 12 : 12), y: y === 0.5 ? at.y + at.height / 2 : stage.y + (y ? stage.height - 12 : 12) };
	const isPast = async () => { const { box } = await middle(page, parts[part]); return { left: box.x + box.width < stage.x, right: box.x > stage.x + stage.width, top: box.y + box.height < stage.y, bottom: box.y > stage.y + stage.height }[edge] ?? false; };
	await zoomPast(page, spot, isPast);
	check(await isPast(), 'the part is still in sight');
	const waits = async (when: string) => {
		const now = await read(page, part);
		tell(`${when}: ${says(now)}`);
		inArea(kit, now, when);
		if (what === 'new') check(now.words === 'Half of it', `${when}: its words are gone`);
		return now;
	};
	const past = await waits('zoomed past');
	if (past.box) {
		const far = { left: past.box.x - stage.x, right: stage.x + stage.width - past.box.x - past.box.width, top: past.box.y - stage.y, bottom: stage.y + stage.height - past.box.y - past.box.height }[edge] ?? 0;
		tell(`${round(far)} from that edge`);
		check(far < 9, `it is ${round(far)} from the edge its part is behind`);
	}
	await shot();
	await watch(page);
	const drag = await hold(page);
	for (const to of [-300, 0, 300, 700, 0]) { await drag(to); await waits(`the divider ${to}`); }
	await page.mouse.up();
	check(!(await watched(page)).includes('none'), 'it went for a moment');
	await button(page, /^Zoomed to/).evaluate((node) => (node as HTMLElement).click());
	await still(page, 700);
	const back = await waits('all of it shows');
	check(back.box && first.box && Math.abs(back.box.x - first.box.x) < 2 && Math.abs(back.box.y - first.box.y) < 2, `it is not back: ${show(back.box)}, first ${show(first.box)}`);
});
for (const part of ['name', 'change', 'fourth', 'pay'] as const) attempt('edges', `the divider to both its ends, a half comment on ${part}`, { size: 'desktop' }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await begin(page, part, 'Half of it');
	const first = await read(page, part);
	tell(`at first: ${says(first)}`);
	await watch(page);
	const drag = await hold(page);
	for (const to of [-400, 0, 300, 700]) { await drag(to); const now = await read(page, part); tell(`${to}: ${says(now)}`); inArea(kit, now, `the divider ${to}`); check(now.words === 'Half of it', `${to}: its words are gone`); }
	await shot();
	await drag(0);
	await page.mouse.up();
	await still(page, 500);
	const back = await read(page, part);
	check(back.box && first.box && Math.abs(back.box.x - first.box.x) < 2 && Math.abs(back.box.y - first.box.y) < 2, `it is not back: ${show(back.box)}, first ${show(first.box)}`);
	check(!(await watched(page)).includes('none'), 'it went for a moment');
});

// --- The window made smaller.
for (const part of ['change', 'pay', 'fourth'] as const) for (const what of ['new', 'note'] as const) attempt('window', `the window made smaller, ${what} on ${part}`, { size: 'desktop', replies: what === 'note' ? 3 : 0 }, async (kit) => {
	const { page, tell, check, shot } = kit;
	if (what === 'new') await begin(page, part, 'Half of it'); else await note(page, part);
	tell(`at first: ${says(await read(page, part))}`);
	await watch(page);
	for (const [width, height] of [[1000, 800], [800, 800], [1280, 800], [1280, 520], [1280, 400], [900, 480], [1280, 800]] as const) {
		await page.setViewportSize({ width, height });
		const frames = await page.evaluate(() => new Promise<number>((done) => { let n = 0; const count = () => { n++; requestAnimationFrame(count); }; requestAnimationFrame(count); setTimeout(() => done(n), 350); }));
		const early = await read(page, part);
		await still(page, 700);
		const now = await read(page, part);
		tell(`${width}×${height}, ${frames} frames in 350 ms${show(early.box) === show(now.box) ? '' : `, first at ${show(early.box)}`}: ${says(now)}`);
		// Scrolled out of sight by the browser as the page is laid out anew, or by nobody: it stays all the same.
		inArea(kit, now, `${width}×${height}`);
		if (what === 'new') check(now.words === 'Half of it', `${width}×${height}: its words are gone`);
		if (height === 400) await shot();
	}
	check(!(await watched(page)).includes('none'), 'it went for a moment');
});

// --- Six lines, close to the foot.
for (const size of ['desktop', 'low', 'tablet'] as const) for (const from of [40, 84, 112, 150, 190, 0]) attempt('typing', `six lines, ${size}, ${from ? `its part ends ${from} over the foot` : 'on the foot itself'}`, { size, keys: size === 'tablet', long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	const keys = size === 'tablet' ? 420 : 0;
	const part: Part = from ? 'fourth' : 'pay';
	const { stage } = await read(page);
	if (from) { const { box } = await middle(page, parts.fourth); await putAt(page, 'fourth', stage.height - keys - from - box.height); }
	await begin(page, part);
	if (keys) await keyboard(page, keys);
	const first = await read(page, part);
	tell(`no words: ${says(first)}`);
	const side = sideOf(first);
	if (from && from <= 150) check(side === 'over', `it opens ${side}`);
	for (let n = 1; n <= 6; n++) {
		if (n > 1) await page.keyboard.press('Shift+Enter');
		await page.keyboard.insertText(`Line ${n} of six`);
		await still(page, 200);
		const now = await read(page, part);
		tell(`${n}: ${says(now)}`);
		check(sideOf(now) === side, `${n} lines: it went from ${side} to ${sideOf(now)}`);
		inArea(kit, now, `${n} lines`);
		check((now.line ?? 0) > 0.95, `${n} lines: ${Math.round((now.line ?? 0) * 100)}% of the line is in sight`);
		check(now.arrow, `${n} lines: the arrow is out of sight`);
	}
	await shot();
	await upAndBack(kit, part, 4);
});

// --- From one to another, and from begun to found.
const tag = (page: Page) => popover(page).evaluate((node) => { const was = node.dataset.seen; node.dataset.seen = 'yes'; return Boolean(was); });
for (const [a, b] of [[500, 180], [180, 500]] as const) attempt('switch', `a note at ${a}, then straight to one at ${b}`, { size: 'desktop', replies: 3, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	const [low, high] = a > b ? ['sixth', 'second'] as const : ['second', 'sixth'] as const;
	await putAt(page, low, a);
	await note(page, low);
	const first = await read(page, low);
	tell(`the first: ${says(first)}`);
	check(sideOf(first) === due(first, false), `the first is ${sideOf(first)}, not ${due(first, false)}`);
	await tag(page);
	await watch(page);
	await note(page, high);
	const now = await read(page, high);
	tell(`the second, ${(await tag(page)) ? 'in the same box' : 'in a box of its own'}: ${says(now)}; by way of ${some(await watched(page))}`);
	check(sideOf(now) === due(now, false), `the second is ${sideOf(now)}, not ${due(now, false)}`);
	await shot();
});
for (const size of ['desktop', 'tablet'] as const) attempt('switch', `begun low, and found late as something else, ${size}`, { size, late: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	const { stage } = await read(page);
	const at = { x: stage.x + stage.width / 2, y: stage.y + stage.height - 130 };
	// Nothing was pointed at there yet, so it's begun at the spot alone.
	if (size === 'tablet') await page.touchscreen.tap(at.x, at.y); else { await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.mouse.up(); }
	await field(page).waitFor();
	await tag(page);
	const unseen = await read(page);
	await page.keyboard.insertText('Begun');
	await still(page, 100);
	check(await popover(page).evaluate((node) => getComputedStyle(node).opacity === '0').catch(() => true), 'it shows before its part is found');
	await page.locator('.marks em').first().waitFor();
	await still(page, 500);
	const now = await read(page);
	const over = await page.locator('.marks .live').first().boundingBox();
	const its = { ...now, ...(over && { part: { x: over.x + 2, y: over.y + 2, width: over.width - 4, height: over.height - 4 } }) };
	tell(`unseen at ${show(unseen.box)}; found, ${(await tag(page)) ? 'in the same box' : 'in a box of its own'}: ${says(its)}`);
	check(now.words === 'Begun', `it says “${now.words}”`);
	check(now.focused, 'the field has not the keyboard');
	check(sideOf(its) === due(its, true), `it is ${sideOf(its)}, not ${due(its, true)}`);
	inArea(kit, now, 'found');
	await shot();
});
attempt('switch', 'what is there gets smaller as it is pressed', { size: 'desktop', late: true, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	const row = inside(page).locator('li:nth-child(4)');
	const tall = (height: string) => row.evaluate((node, height) => { (node as HTMLElement).style.minHeight = height; }, height);
	await tall('590px');
	const { stage } = await read(page);
	await inside(page).locator('html').evaluate((_, by) => { scrollBy({ top: by, behavior: 'instant' }); }, ((await row.boundingBox())?.y ?? 0) - stage.y - 100);
	await still(page, 900);
	await page.mouse.move(stage.x + stage.width / 2, stage.y + 130);
	await page.locator('.marks .live').first().waitFor();
	await still(page, 900);
	await tall('92px');
	await page.mouse.down();
	await page.mouse.up();
	await field(page).waitFor();
	await tag(page);
	await still(page, 100);
	const unseen = await read(page);
	await page.keyboard.insertText('Begun');
	await still(page, 1800);
	const now = await read(page);
	const over = await page.locator('.marks .live').first().boundingBox();
	const its = { ...now, ...(over && { part: { x: over.x + 2, y: over.y + 2, width: over.width - 4, height: over.height - 4 } }) };
	tell(`unseen at ${show(unseen.box)}; found, ${(await tag(page)) ? 'in the same box' : 'in a box of its own'}: ${says(its)}`);
	check(now.words === 'Begun' && now.focused, 'the words or the keyboard are gone');
	check(sideOf(its) === due(its, true), `it is ${sideOf(its)}, not ${due(its, true)}`);
	await shot();
});

// --- Replies that come in.
for (const y of [330, 430, 500]) for (const isWriting of [false, true]) attempt('replies', `replies come in from another window, its part at ${y}${isWriting ? ', as one is written' : ''}`, { size: 'desktop', replies: 0, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	await note(page, 'fourth');
	if (isWriting) { await reply(page); await field(page).fill('Mine, half written'); await still(page); }
	const first = await read(page, 'fourth');
	tell(`at first: ${says(first)}`);
	await watch(page);
	for (let n = 1; n <= 3; n++) {
		await page.evaluate(async ({ n, words }) => { await fetch('/prototypes/order/comments/comment-fourth', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reply: { id: crypto.randomUUID?.() ?? `other-${n}`, words } }) }); }, { n, words: `${n}. ${wide(2)}` });
		await still(page, 600);
		const now = await read(page, 'fourth');
		tell(`${n} more: ${says(now)}`);
		inArea(kit, now, `${n} more`);
		check(sideOf(now) !== 'on', `${n} more: it lies on its part`);
		if (!isWhole(now)) check(sideOf(now) === due(now, false), `${n} more: it is ${sideOf(now)}, not ${due(now, false)}`);
		if (isWriting) { check(now.words === 'Mine, half written', `${n} more: its words are gone`); check((now.line ?? 0) > 0.95 && now.arrow, `${n} more: the field is not in sight`); }
	}
	tell(`by way of ${some(await watched(page))}`);
	await shot();
});

// --- The part above the area, then the keyboard up.
const shiftTo = async (kit: Kit, part: Part, when: string, top: number) => {
	const now = await read(kit.page, part);
	kit.tell(`${when}: ${says(now)}; the part starts ${now.part ? round(now.part.y - now.stage.y) : '?'} under the area's top`);
	if (now.part) kit.check(Math.abs(now.part.y - now.stage.y - top) < 1.6, `${when}: the part starts ${round(now.part.y - now.stage.y)} under the area's top, not ${top}`);
	return now;
};
for (const part of ['name', 'second'] as const) for (const what of ['new', 'reply'] as const) attempt('above', `zoomed in with the part above, the keyboard up, ${what} on ${part}`, { size: isSafari || engine === 'firefox' ? 'upright' : 'tablet', replies: 3, keys: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	if (what === 'new') await begin(page, part, 'Half of it'); else { await note(page, part); await reply(page); await field(page).fill('Half of it'); }
	const { stage } = await read(page, part);
	await zoomPast(page, { x: stage.x + 40, y: stage.y + stage.height - 12 }, async () => { const { box } = await middle(page, parts[part]); return box.y + box.height < stage.y - 60; });
	const past = await read(page, part);
	tell(`zoomed past: ${says(past)}`);
	inArea(kit, past, 'zoomed past');
	await shot('down');
	await watch(page);
	await keyboard(page, 420);
	const places = await watched(page);
	const now = await shiftTo(kit, part, 'the keyboard up', 12);
	tell(`by way of ${some(places)}`);
	inArea(kit, now, 'the keyboard up');
	check((now.line ?? 0) > 0.95 && now.arrow, 'the keyboard up: the field is not in sight');
	check(now.words === 'Half of it', 'its words are gone');
	await goesAlong(kit, now, places, what === 'new');
	await shot('up');
	await keyboard(page, 0);
	const down = await read(page, part);
	tell(`down again: ${says(down)}`);
	inArea(kit, down, 'down again');
	check(down.words === 'Half of it', 'its words are gone after');
});
for (const scale of [1, 2]) attempt('above', `a phone’s sheet, its part scrolled above, the keyboard up${scale > 1 ? ', pinched in' : ''}`, { size: 'phone', path: '/open/order', keys: true, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'second', 200);
	await begin(page, 'second', 'Half of it');
	await inside(page).locator('html').evaluate(() => { scrollBy({ top: 300, behavior: 'instant' }); });
	await still(page, 500);
	tell(`scrolled: ${says(await read(page, 'second'))}`);
	const top = scale > 1 ? 90 : 0;
	await page.evaluate(({ scale, top }) => Object.assign(window, { scale, panned: top }), { scale, top });
	await keyboard(page, 336);
	const now = await shiftTo(kit, 'second', 'the keyboard up', top + 12);
	check(now.words === 'Half of it', 'its words are gone');
	await shot();
});

// --- The kit's other popovers.
const others = {
	Size: { name: /^Size: /, shows: 'Size' }, versions: { name: /^Version: /, shows: 'Version', kind: 'nine' }, agents: { name: /^Agent: /, shows: 'Agent' },
	prototypes: { name: /^Prototype: /, shows: 'Prototype' }, code: { name: /^Open on a phone/, shows: '' }, 'a comment’s own': { name: /^More actions/, shows: 'More actions' },
} as const;
for (const [what, { name, shows, ...its }] of Object.entries(others)) for (const size of ['desktop', 'low', 'lower', 'tablet'] as const) attempt('others', `${what}, ${size}`, { size, replies: 3, long: true, ...its }, async (kit) => {
	const { page, tell, check, shot } = kit;
	if (what === 'a comment’s own') { await putAt(page, 'fourth', 60); await note(page, 'fourth'); }
	const opens = (what === 'a comment’s own' ? popover(page) : page).getByRole('button', { name }).first();
	await opens.evaluate((node) => (node as HTMLElement).click());
	const menu = shows ? page.getByRole('menu', { name: shows, exact: true }) : page.getByRole('dialog', { name: 'Open on a phone' });
	await menu.waitFor();
	await still(page, 700);
	const now = await menu.evaluate((node) => { const one = node.closest('[data-tg-popover-surface]') ?? node; const { x, y, width, height } = one.getBoundingClientRect(); return { box: { x, y, width, height }, all: one.scrollHeight, wide: innerWidth, high: innerHeight }; });
	const by = await opens.boundingBox();
	if (!by) throw new Error('Its button has no place');
	const side = now.box.y >= by.y + by.height ? 'under' : now.box.y + now.box.height <= by.y ? 'over' : 'on';
	tell(`${side}, ${now.all <= Math.ceil(now.box.height) + 1 ? 'whole' : `scrolls ${now.all}`}, ${show(now.box)}; button ${show(by)}; window ${now.wide}×${now.high}`);
	check(now.box.x >= 7.4 && now.box.y >= 7.4 && now.box.x + now.box.width <= now.wide - 7.4 && now.box.y + now.box.height <= now.high - 7.4, 'it leaves the window');
	check(side !== 'on', 'it lies on its button');
	await shot();
});

// --- The field in what scrolls around it.
const pathOf = async (page: Page) => (await watched(page)).filter((one) => !['none', 'unseen'].includes(one));
const inside2 = (page: Page) => inside(page).locator('html').evaluate(() => scrollY);
const eight = (word: string) => [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${word} ${n} of eight`).join('\n');
const shows = ({ check }: Kit, now: Now, when: string) => { check((now.line ?? 0) > 0.95 && now.arrow, `${when}: its foot is not in sight: the line ${Math.round((now.line ?? 0) * 100)}%, the arrow ${now.arrow ? 'in' : 'OUT'}`); check(now.focused, `${when}: the field has not the keyboard`); };
/** Changes a line further up, then goes on at the end. */
async function upAndBack(kit: Kit, part: Part, up: number) {
	const { page, tell, check } = kit;
	for (let n = 0; n < up; n++) await page.keyboard.press('ArrowUp');
	await still(page, 150);
	await page.keyboard.insertText(' and');
	await still(page, 250);
	const now = await read(page, part);
	tell(`${up} up and a word: scrolled ${round(now.by)}, that line ${Math.round((now.caret ?? 0) * 100)}%; ${says(now)}`);
	check((now.caret ?? 0) > 0.95, `${up} up: the line being changed is ${Math.round((now.caret ?? 0) * 100)}% in sight`);
	await page.keyboard.insertText(' more');
	await still(page, 250);
	const again = await read(page, part);
	check((again.caret ?? 0) > 0.95 && Math.abs(again.by - now.by) < 1, `${up} up, one more word: it scrolled ${round(now.by)} to ${round(again.by)}, the line ${Math.round((again.caret ?? 0) * 100)}%`);
	await field(page).evaluate((node) => (node as HTMLTextAreaElement).setSelectionRange(1e6, 1e6));
	await page.keyboard.insertText('.');
	await still(page, 250);
	const last = await read(page, part);
	tell(`at the end again: ${says(last)}`);
	shows(kit, last, 'at the end again');
}
for (const [size, y] of [['lower', 150], ['low', 180], ['desktop', 250]] as const) for (const what of ['Reply', 'Edit'] as const) attempt('field', `reading, then ${what}, ${size}, its part at ${y}`, { size, replies: 3 }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	await note(page, 'fourth');
	const glass = await inside2(page);
	tell(`reading: ${says(await read(page, 'fourth'))}`);
	await watch(page);
	if (what === 'Reply') await reply(page);
	else {
		await popover(page).getByRole('button', { name: 'More actions' }).first().click();
		await page.getByRole('menuitem', { name: 'Edit' }).click();
		await field(page).waitFor();
		await still(page, 450);
	}
	const now = await read(page, 'fourth');
	tell(`${what}: scrolled ${round(now.by)}; ${says(now)}`);
	shows(kit, now, what);
	inArea(kit, now, what);
	if (isWhole(now)) check(now.by === 0, `all of it fits, and it scrolled ${now.by}`);
	await shot();
	await field(page).fill(eight(what));
	await still(page);
	const then = await read(page, 'fourth');
	tell(`eight lines: ${says(then)}`);
	shows(kit, then, 'eight lines');
	inArea(kit, then, 'eight lines');
	await upAndBack(kit, 'fourth', 3);
	await shot('eight');
	check((await inside2(page)) === glass && (await read(page)).page === 0, 'the page or the prototype scrolled');
	tell(`by way of ${some(await watched(page))}`);
});
for (const [size, from] of [['desktop', 84], ['desktop', 112], ['low', 84], ['wide', 400], ['tablet', 84]] as const) attempt('field', `half written, put away and gone on with, ${size}, its part ends ${from} over the foot`, { size, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	const { stage } = await read(page);
	const { box } = await middle(page, parts.fourth);
	await putAt(page, 'fourth', stage.height - from - box.height);
	const glass = await inside2(page);
	await watch(page);
	await begin(page, 'fourth');
	const opens = await pathOf(page);
	tell(`it opens by way of ${some(opens)}`);
	const first = await read(page, 'fourth');
	check(first.by === 0, `it scrolled ${first.by} as it opened`);
	await field(page).fill('Six 1\nSix 2\nSix 3\nSix 4\nSix 5\nSix 6');
	await still(page);
	const six = await read(page, 'fourth');
	tell(`six lines: ${says(six)}`);
	shows(kit, six, 'six lines');
	await page.getByRole('textbox', { name: /^Message to/ }).click();
	await field(page).waitFor({ state: 'detached' });
	await still(page);
	await watch(page);
	await page.getByRole('button', { name: /^Go on writing/ }).first().evaluate((node) => (node as HTMLElement).click());
	await field(page).waitFor();
	await still(page, 60);
	const early = await read(page, 'fourth');
	await still(page, 500);
	const now = await read(page, 'fourth');
	tell(`gone on with, scrolled ${round(early.by)} at first, then ${round(now.by)}: ${says(now)}; by way of ${some(await pathOf(page))}`);
	shows(kit, now, 'gone on with');
	inArea(kit, now, 'gone on with');
	if (isWhole(now)) check(now.by === 0, `all of it fits, and it scrolled ${now.by}`);
	await upAndBack(kit, 'fourth', 4);
	await shot();
	check((await inside2(page)) === glass && (await read(page)).page === 0, 'the page or the prototype scrolled');
});
for (const what of ['new', 'reply'] as const) attempt('field', `a phone’s sheet with the keyboard up, eight lines, ${what}`, { size: 'phone', path: '/open/order', keys: true, long: true, replies: 3 }, async (kit) => {
	const { page, tell, shot } = kit;
	await putAt(page, 'second', 200);
	if (what === 'new') await begin(page, 'second'); else { await note(page, 'second'); await reply(page); }
	await keyboard(page, 336);
	const now = await read(page, 'second');
	tell(`the keyboard up: ${says(now)}`);
	shows(kit, now, 'the keyboard up');
	await field(page).fill(eight('Line'));
	await still(page);
	const then = await read(page, 'second');
	tell(`eight lines: ${says(then)}`);
	shows(kit, then, 'eight lines');
	await upAndBack(kit, 'second', 3);
	await shot();
});

// --- What someone reads in a box that scrolls stays where it is. At the end, what's said next is followed.
type Read = { size: string; y: number; isWriting: boolean; inner: number; outer: number };
const reads: Record<string, Read> = {
	'the box scrolled partway, lower': { size: 'lower', y: 150, isWriting: false, inner: 1e6, outer: 60 },
	'the box scrolled partway, low': { size: 'low', y: 180, isWriting: false, inner: 1e6, outer: 30 },
	'the box scrolled partway, a reply half written, lower': { size: 'lower', y: 150, isWriting: true, inner: 1e6, outer: 10 },
	'the talk scrolled up, desktop': { size: 'desktop', y: 250, isWriting: false, inner: 30, outer: 0 },
	'the talk scrolled up, a reply half written, desktop': { size: 'desktop', y: 250, isWriting: true, inner: 30, outer: 0 },
	'both scrolled, lower': { size: 'lower', y: 150, isWriting: false, inner: 30, outer: 60 },
	'at the end, desktop': { size: 'desktop', y: 250, isWriting: false, inner: 1e6, outer: 0 },
	'at the end, a reply half written, desktop': { size: 'desktop', y: 250, isWriting: true, inner: 1e6, outer: 0 },
	'at the end, lower': { size: 'lower', y: 150, isWriting: false, inner: 1e6, outer: 1e6 },
};
for (const [name, { size, y, isWriting, inner, outer }] of Object.entries(reads)) attempt('reading', name, { size, replies: 3 }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	await note(page, 'fourth');
	const opened = await popover(page).evaluate((node) => { const talk = node.querySelector('.talk'); return talk ? (window as never as Ways).fromEnd(talk) : -1; });
	check(Math.abs(opened) < 2, `it opened ${opened} from its end`);
	if (isWriting) { await reply(page); await field(page).fill('Mine, half written'); await still(page); }
	await popover(page).evaluate((node, { inner, outer }) => { const { put } = window as never as Ways; const talk = node.querySelector('.talk'); put(talk?.closest('[data-scrolls]') ?? node, outer); if (talk) put(talk, inner); }, { inner, outer });
	await still(page);
	const at = async () => await popover(page).evaluate((node) => {
		const talk = node.querySelector('.talk');
		if (!talk) return { words: 'no talk', top: 0, end: false, by: '' };
		// The first words of the talk that show, and how far under the box's top they are.
		const [box, own] = [node.getBoundingClientRect(), talk.getBoundingClientRect()];
		const from = Math.max(box.top, own.top, node.querySelector('.told.stays header')?.getBoundingClientRect().bottom ?? 0); const under = Math.min(box.bottom, node.querySelector('.acts.stays, .field')?.getBoundingClientRect().top ?? box.bottom);
		const { fromEnd, most } = window as never as Ways; const around = talk.closest('[data-scrolls]') ?? node; const by = `${Math.round(most(around) - fromEnd(around))}/${most(around)}, the talk ${Math.round(most(talk) - fromEnd(talk))}/${most(talk)}`;
		const end = fromEnd(talk) < 2 && own.bottom <= under + 2;
		for (const one of talk.querySelectorAll('p, button')) {
			const range = document.createRange();
			range.selectNodeContents(one);
			const rows = [...range.getClientRects()].filter((row) => row.height > 4);
			const n = rows.findIndex((row) => row.top >= from - 1);
			if (n >= 0) return { words: `${[...talk.querySelectorAll('p, button')].indexOf(one)}: ${one.textContent?.trim().slice(0, 18)} row ${n}`, top: (rows[n]?.top ?? 0) - box.top, end, by };
		}
		return { words: '', top: 0, end, by };
	});
	const first = await at();
	tell(`reading “${first.words}”, ${round(first.top)} under the top${first.end ? ', the end in sight' : ''}, scrolled ${first.by}; ${says(await read(page, 'fourth'))}`);
	check(first.end === name.startsWith('at the end'), `the end is ${first.end ? '' : 'not '}in sight`);
	const stays = async (when: string, was = first) => {
		const now = await at();
		tell(`${when}: “${now.words}”, ${round(now.top)} under the top${now.end ? ', the end in sight' : ''}, scrolled ${now.by}; ${says(await read(page, 'fourth'))}`);
		check(now.words === was.words && Math.abs(now.top - was.top) < 1.5, `${when}: what was read moved, from “${was.words}” at ${round(was.top)} to “${now.words}” at ${round(now.top)}`);
	};
	for (let n = 1; n <= 2; n++) {
		await page.evaluate(async ({ n, words }) => { await fetch('/prototypes/order/comments/comment-fourth', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reply: { id: crypto.randomUUID?.() ?? `other-${n}`, words } }) }); }, { n, words: `${n}. New: ${wide(1)}` });
		await still(page, 700);
		if (!first.end) { await stays(`${n} more from another window`); continue; }
		const now = await at();
		tell(`${n} more: “${now.words}”, scrolled ${now.by}`);
		check(/the talk (\d+)\/\1$/.test(now.by), `${n} more: the end was not followed: ${now.by}`);
	}
	const then = await at();
	const { width, height } = page.viewportSize() ?? { width: 1280, height: 420 };
	for (const [w, h] of [[width - 160, height], [width, height]] as const) { await page.setViewportSize({ width: w, height: h }); await still(page, 700); await stays(`the window ${w}×${h}`, then); }
	const drag = await hold(page);
	for (const by of [-120, 60, 0]) { await drag(by); await stays(`the divider ${by}`, then); }
	await page.mouse.up();
	await shot();
});

// --- A long talk opens at what was said last, from the first frame it's seen in.
const frames = (page: Page) => page.evaluate(() => {
	const its = window as never as { ends: string[]; stopEnds: () => void };
	its.ends = [];
	let frame = 0;
	const look = () => {
		const box = [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-tg-popover-surface], .sheet')].find((one) => /comment/i.test(one.getAttribute('aria-label') ?? ''));
		const talk = box?.querySelector('.talk');
		if (box && talk) {
			const last = [...talk.querySelectorAll('p, button')].at(-1)?.getBoundingClientRect();
			const [a, b] = [box.getBoundingClientRect(), talk.getBoundingClientRect()];
			// How far the last words' end is under what shows of them, and the comment that's in it.
			const now = `${talk.textContent?.trim().split(':')[0]} ${last ? Math.round(last.bottom - Math.min(a.bottom, b.bottom)) : '?'}`;
			if (its.ends.at(-1) !== now) its.ends.push(now);
		}
		frame = requestAnimationFrame(look);
	};
	look();
	its.stopEnds = () => cancelAnimationFrame(frame);
});
const ends = (page: Page) => page.evaluate(() => { const its = window as never as { ends: string[]; stopEnds: () => void }; its.stopEnds(); return its.ends; });
const isShown = (seen: string[]) => seen.length > 0 && seen.every((one) => Number(one.split(' ').at(-1)) <= 8);
for (const [size, y, more] of [['desktop', 250, {}], ['desktop', 330, {}], ['wide', 700, {}], ['low', 180, {}], ['lower', 150, {}], ['lower', 240, {}], ['tablet', 420, {}], ['phone', 200, { path: '/open/order' }]] as const) attempt('opens', `at what was said last, ${size}, its part at ${y}`, { size, replies: 3, long: true, ...more }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	await frames(page);
	await note(page, 'fourth');
	const first = await ends(page);
	tell(`as it opens, the last words end this far out of sight: ${first.join(' → ')}; ${says(await read(page, 'fourth'))}`);
	check(isShown(first), `what was said last did not show: ${first.join(' → ')}`);
	await shot();
	// Read further up, then answered and taken back.
	await reply(page);
	await field(page).press('Escape').catch(() => undefined);
	if (await field(page).count()) await page.getByRole('button', { name: 'Cancel' }).first().click();
	await still(page, 400);
	await frames(page);
	await still(page, 100);
	const back = await ends(page);
	tell(`a reply taken back: ${back.join(' → ')}`);
	check(isShown(back), `after a reply taken back: ${back.join(' → ')}`);
	// Its part at 150 has the second's out of sight, over the area.
	if (size === 'phone' || y === 150) return;
	await popover(page).evaluate((node) => { const { put } = window as never as Ways; put(node, 0); const talk = node.querySelector('.talk'); if (talk) put(talk, 0); });
	await still(page, 200);
	await frames(page);
	await note(page, 'second');
	// Its frames can come late where the machine is slow.
	await page.waitForFunction(() => (window as never as { ends: string[] }).ends.some((one) => one.startsWith('second')), undefined, { timeout: 5000 }).catch(() => undefined);
	const next = (await ends(page)).filter((one) => one.startsWith('second'));
	tell(`another in its place: ${next.join(' → ')}; ${says(await read(page, 'second'))}`);
	check(isShown(next), `another in its place: ${next.join(' → ')}`);
});
for (const [size, y] of [['lower', 150], ['desktop', 250]] as const) attempt('opens', `the field stays where it is as replies come in over it, ${size}`, { size, replies: 0, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	await note(page, 'fourth');
	await reply(page);
	await field(page).fill('Mine 1\nMine 2\nMine 3');
	await still(page);
	const at = () => popover(page).evaluate((node) => Math.round(node.getBoundingClientRect().bottom - (node.querySelector('.field')?.getBoundingClientRect().bottom ?? 0)));
	const was = await at();
	tell(`at first: the field ends ${was} over the box's foot; ${says(await read(page, 'fourth'))}`);
	for (let n = 1; n <= 3; n++) {
		await page.evaluate(async ({ n, words }) => { await fetch('/prototypes/order/comments/comment-fourth', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reply: { id: crypto.randomUUID?.() ?? `other-${n}`, words } }) }); }, { n, words: `${n}. ${wide(1)}` });
		await still(page, 700);
		const now = await read(page, 'fourth');
		const by = await at();
		tell(`${n} more: the field ends ${by} over the box's foot; ${says(now)}`);
		check(Math.abs(by - was) < 2, `${n} more: the field moved from ${was} to ${by} over the box's foot`);
		shows(kit, now, `${n} more`);
	}
	await shot();
});

// --- What's written stays in sight as its room changes, from the first frame.
const feet = (page: Page) => page.evaluate(() => {
	const its = window as never as { feet: string[]; stopFeet: () => void };
	its.feet = [];
	let frame = 0;
	const look = () => {
		const box = [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-tg-popover-surface], .sheet')].find((one) => /comment/i.test(one.getAttribute('aria-label') ?? ''));
		const [own, lines] = [box?.querySelector('.field'), box?.querySelector('.lines')];
		if (box && own && lines && getComputedStyle(box).visibility !== 'hidden') {
			const [a, b] = [box.getBoundingClientRect(), own.getBoundingClientRect()];
			// How far the field's foot is under its box's, and its lines' end under what shows of them.
			const now = `${Math.max(0, Math.round(b.bottom - a.bottom))}/${Math.round((window as never as Ways).fromEnd(lines))}`;
			if (its.feet.at(-1) !== now) its.feet.push(now);
		}
		frame = requestAnimationFrame(look);
	};
	look();
	its.stopFeet = () => cancelAnimationFrame(frame);
});
const footsteps = (page: Page) => page.evaluate(() => { const its = window as never as { feet: string[]; stopFeet: () => void }; its.stopFeet(); return its.feet; });
const putAway = async (page: Page) => { await page.getByRole('textbox', { name: /^Message to/ }).click(); await field(page).waitFor({ state: 'detached' }); await still(page); };
for (const [size, y, n] of [['desktop', 250, 3], ['desktop', 250, 4], ['desktop', 250, 6], ['desktop', 560, 4], ['low', 300, 6], ['lower', 150, 4], ['lower', 150, 6]] as const) attempt('follow', `one paragraph of ${n * 66} letters gone on with, ${size}, its part at ${y}`, { size, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	await begin(page, 'fourth', wide(n));
	const first = await read(page, 'fourth');
	tell(`written: ${says(first)}`);
	shows(kit, first, 'written');
	await putAway(page);
	await feet(page);
	await page.getByRole('button', { name: /^Go on writing/ }).first().evaluate((node) => (node as HTMLElement).click());
	await field(page).waitFor();
	await still(page, 500);
	const went = await footsteps(page);
	const now = await read(page, 'fourth');
	tell(`gone on with: ${says(now)}; its foot and its last line out of sight by ${went.join(' → ')}`);
	shows(kit, now, 'gone on with');
	check(went.every((one) => one.split('/').every((by) => Number(by) <= 2)), `its end was out of sight on the way: ${went.join(' → ')}`);
	await shot();
});
for (const [what, up] of [['at its end', 0], ['four lines up', 4]] as const) for (const kind of ['reply', 'new'] as const) attempt('follow', `the window made lower as someone writes ${what}, ${kind}`, { size: 'desktop', replies: 3, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', kind === 'new' ? 120 : 250);
	if (kind === 'new') await begin(page, 'fourth'); else { await note(page, 'fourth'); await reply(page); }
	await field(page).fill('Mine 1\nMine 2\nMine 3\nMine 4\nMine 5');
	for (let n = 0; n < up; n++) await page.keyboard.press('ArrowUp');
	await still(page);
	tell(`at first: ${says(await read(page, 'fourth'))}`);
	let last = 800;
	for (const to of [600, 500, 440, 400, 300, 440, 800]) {
		for (let n = 1; n <= 5; n++) { await page.setViewportSize({ width: 1280, height: Math.round(last + ((to - last) * n) / 5) }); await page.waitForTimeout(30); }
		last = to;
		await drawn(page);
		const now = await read(page, 'fourth');
		tell(`${to} high: scrolled ${round(now.by)}, the caret's line ${Math.round((now.caret ?? 0) * 100)}%; ${says(now)}`);
		if (up) { await page.keyboard.insertText('x'); await still(page, 150); const then = await read(page, 'fourth'); check((then.caret ?? 0) > 0.95, `${to} high, a letter: the line being changed is ${Math.round((then.caret ?? 0) * 100)}% in sight`); }
		else shows(kit, now, `${to} high`);
		if (to === 400) await shot();
		if (to === 800 && kind === 'new') check(isWhole(now), `800 high again: it is only ${round(now.box?.height ?? 0)} high`);
	}
});
attempt('follow', 'the window made lower as someone reads, a reply half written', { size: 'lower', replies: 3 }, async (kit) => {
	const { page, tell, check } = kit;
	await putAt(page, 'fourth', 150);
	await note(page, 'fourth');
	await reply(page);
	await field(page).fill('Mine, half written');
	await still(page);
	const from = () => popover(page).evaluate((node) => { const { most, fromEnd } = window as never as Ways; const one = node.querySelector('.talk')?.closest('[data-scrolls]') ?? node; return [Math.round(most(one) - fromEnd(one)), Math.round(fromEnd(one))]; });
	await popover(page).evaluate((node) => { const { put } = window as never as Ways; put(node.querySelector('.talk')?.closest('[data-scrolls]') ?? node, 10); });
	await still(page);
	const first = await from();
	for (const height of [400, 380, 420]) {
		await page.setViewportSize({ width: 1280, height });
		await drawn(page);
		const now = await read(page, 'fourth');
		const at = await from();
		tell(`${height} high: scrolled ${at[0]}, ${at[1]} from its end, at first ${first}; ${says(now)}`);
		check(at.some((one, n) => Math.abs(one - (first[n] ?? 0)) < 1.5), `${height} high: what was read moved, from ${first} to ${at}`);
	}
});
attempt('follow', 'a sheet made narrower, so its words take more lines', { size: 'slim', path: '/open/order', replies: 3, long: true }, async (kit) => {
	const { page, tell, shot } = kit;
	await putAt(page, 'fourth', 150);
	await note(page, 'fourth');
	await reply(page);
	await field(page).fill(wide(4));
	await still(page);
	for (const width of [500, 440, 400, 340]) {
		await page.setViewportSize({ width, height: 800 });
		await drawn(page);
		const now = await read(page, 'fourth');
		tell(`${width} wide: ${says(now)}`);
		shows(kit, now, `${width} wide`);
	}
	await shot();
});
for (const scale of [1, 2, 3]) for (const keys of [336, 560]) attempt('follow', `a phone’s sheet pinched in ${scale}×, the keyboard ${keys} high`, { size: 'phone', path: '/open/order', keys: true, long: true, replies: 3 }, async (kit) => {
	const { page, tell, shot } = kit;
	await putAt(page, 'second', 200);
	await page.evaluate((scale) => { Object.assign(window, { scale }); visualViewport?.dispatchEvent(new Event('resize')); }, scale);
	await still(page, 400);
	await note(page, 'second');
	await reply(page);
	await keyboard(page, keys);
	const now = await read(page, 'second');
	tell(`the keyboard up: scrolled ${round(now.by)}; ${says(now)}`);
	shows(kit, now, 'the keyboard up');
	await field(page).fill(wide(5));
	await still(page);
	const then = await read(page, 'second');
	tell(`a long paragraph: scrolled ${round(then.by)}; ${says(then)}`);
	shows(kit, then, 'a long paragraph');
	await shot();
});
for (const panned of [0, 130, 180]) for (const part of ['name', 'second'] as const) attempt('follow', `a tablet’s keyboard up, the browser ${panned} down the page, new on ${part}`, { size: isSafari || engine === 'firefox' ? 'upright' : 'tablet', replies: 3, keys: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await begin(page, part, 'Half of it');
	const { stage } = await read(page, part);
	await zoomPast(page, { x: stage.x + 40, y: stage.y + stage.height - 12 }, async () => { const { box } = await middle(page, parts[part]); return box.y + box.height < stage.y - 60; });
	await page.evaluate((panned) => Object.assign(window, { panned }), panned);
	await keyboard(page, 420);
	const top = Math.max(stage.y, panned);
	const now = await shiftTo(kit, part, 'the keyboard up', top - stage.y + 12);
	const name = await page.locator('.marks em').first().boundingBox();
	tell(`in sight from ${top}; its name ${show(name ?? undefined)}; its box ${show(now.box)}`);
	check(name && name.y >= top, `its name is over what is in sight: ${round(name?.y ?? 0)}, not under ${top}`);
	check(name && now.box && (name.y + name.height <= now.box.y || name.y >= now.box.y + now.box.height), 'its name is behind the box');
	await shot();
});
for (const what of ['read', 'written'] as const) attempt('follow', `in the dark, ${what}`, { size: 'desktop', replies: 3, long: true, dark: true }, async ({ page, tell, shot }) => {
	await putAt(page, 'fourth', what === 'read' ? 330 : 250);
	if (what === 'read') await note(page, 'fourth'); else { await begin(page, 'fourth', wide(6)); await putAway(page); await page.getByRole('button', { name: /^Go on writing/ }).first().evaluate((node) => (node as HTMLElement).click()); await field(page).waitFor(); await still(page, 500); }
	tell(says(await read(page, 'fourth')));
	await shot();
});

// --- How late a resize is heard: which part of it, and whether it comes right by itself.
for (const burst of [1, 5, 15]) for (const size of ['desktop', 'wide'] as const) attempt('late', `the window made lower in ${burst}, ${size}`, { size, replies: 3, long: true }, async (kit) => {
	const { page, tell, check } = kit;
	await putAt(page, 'fourth', 250);
	await note(page, 'fourth');
	await reply(page);
	await field(page).fill('Mine 1\nMine 2\nMine 3\nMine 4\nMine 5');
	await still(page);
	const { width, height } = page.viewportSize() ?? { width: 1280, height: 800 };
	const own = () => page.evaluate(() => {
		const its = window as never as { drawn: number; seen: number };
		if (its.drawn === undefined) {
			its.drawn = 0;
			const count = () => { its.drawn++; requestAnimationFrame(count); };
			requestAnimationFrame(count);
			const stage = document.querySelector('.stage');
			if (stage) new ResizeObserver(([one]) => { its.seen = Math.round(one?.contentRect.height ?? 0); }).observe(stage);
		}
		const box = [...document.querySelectorAll('[role="dialog"][data-tg-popover-surface]')].find((one) => /comment/i.test(one.getAttribute('aria-label') ?? ''))?.getBoundingClientRect();
		return { frames: its.drawn, seen: its.seen, stage: Math.round(document.querySelector('.stage')?.getBoundingClientRect().height ?? 0), foot: Math.round(box?.bottom ?? 0), top: Math.round(box?.top ?? 0), high: innerHeight, shown: document.visibilityState };
	});
	await own();
	await still(page);
	let last = height;
	for (const to of [height - 200, height - 300, height]) {
		for (let n = 1; n <= burst; n++) { await page.setViewportSize({ width, height: Math.round(last + ((to - last) * n) / burst) }); if (burst > 1) await page.waitForTimeout(30); }
		last = to;
		const from = Date.now();
		const heard: string[] = [];
		let right = -1;
		while (Date.now() - from < 2500) {
			const now = await own();
			const line = `foot ${now.foot}, stage ${now.stage} heard as ${now.seen}`;
			if (!heard.at(-1)?.includes(line)) heard.push(`${Date.now() - from} ms: frame ${now.frames}, ${line}`);
			if (now.foot <= now.high - 7 && now.top >= 86 && now.high === to) { if (right < 0) right = Date.now() - from; } else right = -1;
			await page.waitForTimeout(50);
		}
		tell(`to ${to}: ${right < 0 ? 'never right' : `right after ${right} ms`}; ${heard.join(' | ')}; at the end frame ${(await own()).frames}`);
		check(right >= 0 && right < 400, `to ${to}: ${right < 0 ? 'never right in 2500 ms' : `right after ${right} ms`}`);
	}
});

// --- A line further up that's being changed: scrolled away it stays away, in sight it stays in sight.
const caretIn = (page: Page) => page.evaluate(() => {
	const its = [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-tg-popover-surface], .sheet')].find((one) => /comment/i.test(one.getAttribute('aria-label') ?? ''));
	const [area, text] = [its?.querySelector('textarea'), its?.querySelector('.same span')?.firstChild];
	if (!its || !area || !text) return;
	const line = document.createRange();
	line.setStart(text, area.selectionStart);
	line.setEnd(text, Math.min(area.selectionStart + 1, text.textContent?.length ?? 0));
	const [at, box] = [line.getClientRects()[0], its.getBoundingClientRect()];
	return at && { from: Math.round(at.top - box.top), to: Math.round(at.bottom - box.top), high: Math.round(box.height), ...(({ most, fromEnd }, all) => ({ by: Math.round(all.reduce((sum, one) => sum + most(one) - fromEnd(one), 0)), most: all.reduce((sum, one) => sum + most(one), 0) }))(window as never as Ways, [its, ...its.querySelectorAll('.lines')]), wide: Math.round(box.width) };
});
for (const from of [84, 112]) for (const [what, away] of [['scrolled away over the top', true], ['in sight', false]] as const) attempt('away', `the first of six lines being changed, ${what}, as the window changes, its part ends ${from} over the foot`, { size: 'desktop', long: true }, async ({ page, tell, check, shot }) => {
	const { stage } = await read(page);
	const { box } = await middle(page, parts.fourth);
	await putAt(page, 'fourth', stage.height - from - box.height);
	await begin(page, 'fourth');
	for (let n = 1; n <= (away ? 12 : 6); n++) { if (n > 1) await page.keyboard.press('Shift+Enter'); await page.keyboard.insertText(`Line ${n} of six`); }
	for (let n = 1; n < (away ? 12 : 6); n++) await page.keyboard.press('ArrowUp');
	await still(page);
	if (away) await popover(page).evaluate((node) => { node.scrollTop = 1e4; for (const one of node.querySelectorAll('.lines')) one.scrollTop = 1e4; });
	await still(page);
	const first = await caretIn(page);
	tell(`at first: ${JSON.stringify(first)}`);
	check(first && (away ? first.to <= 0 : first.from >= -1), `the scene is not as meant: ${JSON.stringify(first)}`);
	for (const [width, height] of [[1280, 796], [1280, 792], [1200, 792], [1280, 798], [1280, 800]] as const) {
		await page.setViewportSize({ width, height });
		await still(page, 400);
		const now = await caretIn(page);
		tell(`${width}×${height}: ${JSON.stringify(now)}`);
		if (away) check(now && now.by >= Math.min(first?.by ?? 0, now.most) - 2, `${width}×${height}: it went back up to the line, from ${first?.by} to ${now?.by}`);
		else { await page.keyboard.insertText('x'); await still(page, 150); const then = await caretIn(page); check(then && then.from >= -1 && then.to <= then.high + 1, `${width}×${height}, a letter: the line is out of sight`); }
	}
	await shot();
});
attempt('away', 'a line further up being changed as a sheet is made wider and back', { size: 'slim', path: '/open/order', replies: 3, long: true }, async ({ page, tell, check, shot }) => {
	await putAt(page, 'fourth', 100);
	await note(page, 'fourth');
	await reply(page);
	await field(page).fill(`${wide(1)}\n${wide(1)}\n${wide(1)}\n${wide(1)}`);
	for (let n = 0; n < 3; n++) await page.keyboard.press('ArrowUp');
	for (const [width, height] of [[340, 260], [500, 260], [340, 240], [500, 300]] as const) {
		await page.setViewportSize({ width, height });
		await still(page, 400);
		const now = await caretIn(page);
		tell(`${width}×${height}: ${JSON.stringify(now)}`);
		await page.keyboard.insertText('x'); await still(page, 150); const then = await caretIn(page); check(then && then.from >= -1 && then.to <= then.high + 1, `${width}×${height}, a letter: the line is out of sight`);
	}
	await shot();
});
// --- A box that got lower as someone wrote takes its room back.
for (const y of [420, 640]) attempt('back', `a reply, a tablet's keyboard up and down again, its part at ${y}`, { size: 'tablet', keys: true, replies: 3, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	await note(page, 'fourth');
	await reply(page);
	await field(page).fill('Mine 1\nMine 2\nMine 3\nMine 4\nMine 5\nMine 6');
	await still(page, 400);
	const first = await read(page, 'fourth');
	tell(`at first: ${says(first)}`);
	for (const keys of [420, 600]) {
		await keyboard(page, keys);
		await still(page, 600);
		const up = await read(page, 'fourth');
		tell(`the keyboard ${keys} up: ${says(up)}`);
		shows(kit, up, `the keyboard ${keys} up`);
		if (keys === 600) await shot('up');
		await keyboard(page, 0);
		await still(page, 600);
		const now = await read(page, 'fourth');
		tell(`down again: ${says(now)}`);
		shows(kit, now, 'down again');
		check(isWhole(now) && Math.abs((now.box?.height ?? 0) - (first.box?.height ?? 0)) < 2, `down again: it is ${round(now.box?.height ?? 0)} high of ${round(first.box?.height ?? 0)}`);
	}
	await shot();
});
// --- What's posted of a phone and a tablet, as someone holding it sees it.
for (const dark of [false, true]) for (const scale of [3, 1]) attempt('shots', `a phone, ${scale > 1 ? 'pinched in' : 'as it is'}, a long reply, ${dark ? 'dark' : 'light'}`, { size: scale > 1 ? 'dense' : 'phone', path: '/open/order', keys: true, long: true, replies: 3, dark }, async (kit) => {
	const { page, tell, shot } = kit;
	await putAt(page, 'second', 200);
	await page.evaluate((scale) => { Object.assign(window, { scale }); visualViewport?.dispatchEvent(new Event('resize')); }, scale);
	await still(page, 400);
	await note(page, 'second');
	await reply(page);
	const keys = 336;
	await keyboard(page, keys);
	await field(page).fill(wide(5));
	await still(page);
	const now = await read(page, 'second');
	tell(`${says(now)}; ${JSON.stringify(await page.locator('.sheet .field').evaluate((node) => { const { x, y, width, height } = node.getBoundingClientRect(); return [x, y, width, height].map(Math.round); }))}`);
	await shot('', { x: 0, y: 0, width: 390 / scale, height: Math.floor((844 - keys) / scale) });
});
attempt('shots', 'a phone, a long talk, dark', { size: 'phone', path: '/open/order', keys: true, long: true, replies: 6, dark: true }, async ({ page, tell, shot }) => {
	await putAt(page, 'second', 200);
	await note(page, 'second');
	tell(says(await read(page, 'second')));
	await shot();
});
attempt('shots', 'a tablet, zoomed in with the part above, its keyboard up, dark', { size: 'tablet', replies: 3, keys: true, dark: true }, async ({ page, tell, shot }) => {
	await begin(page, 'name', 'Half of it');
	const { stage } = await read(page, 'name');
	await zoomPast(page, { x: stage.x + 40, y: stage.y + stage.height - 12 }, async () => { const { box } = await middle(page, parts.name); return box.y + box.height < stage.y - 60; });
	await keyboard(page, 420);
	const name = await page.locator('.marks em').first().boundingBox();
	const now = await read(page, 'name');
	tell(`${says(now)}; its name ${show(name ?? undefined)}`);
	await shot('', { x: 0, y: 0, width: 820, height: 760 });
});
// --- Why it wasn't kept, or can't be: whether that's in sight as it comes.
const reasonIn = (page: Page) => page.evaluate(() => {
	const its = [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-tg-popover-surface], .sheet')].find((one) => /comment/i.test(one.getAttribute('aria-label') ?? ''));
	const why = [...(its?.querySelectorAll<HTMLElement>('p[role="alert"], p[role="status"]') ?? [])].find((one) => one.offsetHeight > 5);
	if (!its || !why) return;
	const [box, at] = [its.getBoundingClientRect(), why.getBoundingClientRect()];
	const keys = (window as never as { keys?: number }).keys ?? 0;
	return { says: why.textContent?.slice(0, 40), seen: Math.round((100 * Math.max(0, Math.min(at.bottom, box.bottom, innerHeight - keys) - Math.max(at.top, box.top))) / at.height), high: Math.round(box.height), by: Math.round(its.scrollTop), most: its.scrollHeight - its.clientHeight };
});
for (const [size, from] of [['desktop', 40], ['desktop', 84], ['desktop', 112], ['desktop', 150], ['low', 84], ['tablet', 40], ['tablet', 112], ['phone', 0]] as const) for (const [when, up] of [['at the end', 0], ['on the first line', 5]] as const) attempt('said', `not kept, the caret ${when} of six, ${size}${from ? `, its part ends ${from} over the foot` : ''}`, { size, long: true, ...(size === 'phone' && { path: '/open/order', keys: true }) }, async (kit) => {
	const { page, tell, check, shot } = kit;
	const { stage } = await read(page);
	{ const { box } = await middle(page, parts.fourth); await putAt(page, 'fourth', from ? stage.height - from - box.height : 200); }
	await begin(page, 'fourth');
	if (!from) await keyboard(page, 560);
	await field(page).fill('Mine 1\nMine 2\nMine 3\nMine 4\nMine 5\nMine 6');
	for (let n = 0; n < up; n++) await page.keyboard.press('ArrowUp');
	await still(page);
	tell(`before: ${says(await read(page, 'fourth'))}`);
	await page.route('**/comments', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
	await page.keyboard.press('Enter');
	await page.getByText('Not saved. Check that artifacts is open').first().waitFor();
	await still(page, 500);
	const why = await reasonIn(page);
	const now = await read(page, 'fourth');
	tell(`${JSON.stringify(why)}; ${says(now)}`);
	check(why && why.seen > 95, `why it was not kept is ${why?.seen}% in sight`);
	if (!up) shows(kit, now, 'not kept');
	if (from) { check(isWhole(now), 'not kept: it is not whole'); check(sideOf(now) === 'over', `not kept: it is ${sideOf(now)}`); }
	await shot();
	await page.keyboard.type('x');
	await still(page);
	const caret = await caretIn(page);
	tell(`a letter more: ${JSON.stringify(caret)}`);
	if (up) check(caret && caret.from >= -1 && caret.to <= caret.high + 1, 'a letter more: the line is out of sight');
});
for (const y of [250, 330]) attempt('said', `not resolved, a long talk, its part at ${y}`, { size: 'desktop', replies: 3, long: true }, async ({ page, tell, check, shot }) => {
	await putAt(page, 'fourth', y);
	await note(page, 'fourth');
	await page.route('**/comments/**', (route) => (route.request().method() === 'GET' ? route.continue() : route.abort()));
	await popover(page).getByRole('button', { name: /^Resolve/ }).first().click();
	await page.getByText(/^Not resolved/).first().waitFor();
	await still(page, 500);
	const why = await reasonIn(page);
	tell(JSON.stringify(why));
	check(why && why.seen > 95, `why it was not resolved is ${why?.seen}% in sight`);
	await shot();
});
for (const from of [84, 150]) attempt('said', `the app closed as six lines are written, its part ends ${from} over the foot`, { size: 'desktop', long: true }, async (kit) => {
	const { page, app, tell, check, shot } = kit;
	const { stage } = await read(page);
	const { box } = await middle(page, parts.fourth);
	await putAt(page, 'fourth', stage.height - from - box.height);
	await begin(page, 'fourth');
	await field(page).fill('Mine 1\nMine 2\nMine 3\nMine 4\nMine 5\nMine 6');
	await app.stop();
	await popover(page).locator('p[role="status"]').first().waitFor({ timeout: 25_000 });
	await still(page, 500);
	const why = await reasonIn(page);
	tell(`${JSON.stringify(why)}; ${says(await read(page))}`);
	check(why && why.seen > 95, `why it can not be kept is ${why?.seen}% in sight`);
	await shot();
});
// --- Only the words scroll: the lowest boxes, whatever's said under the field, by mouse and by touch.
/** Gives the box this much room, wherever the kit has it. */
const force = (page: Page, room?: number) => page.evaluate((room) => {
	const its = window as never as { room?: CSSStyleSheet };
	if (!its.room) { its.room = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, its.room]; }
	its.room.replaceSync(room ? `[data-tg-popover-surface][aria-label$="omment"] { --tg-popover-room: ${room}px !important }` : '');
}, room);
const lowest = (page: Page) => page.evaluate(() => {
	const its = [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-tg-popover-surface], .sheet')].find((one) => /comment/i.test(one.getAttribute('aria-label') ?? ''));
	if (!its) return;
	const a = its.getBoundingClientRect();
	const seen = (one: DOMRect, to = a) => Math.round((100 * Math.max(0, Math.min(one.bottom, a.bottom, to.bottom) - Math.max(one.top, a.top, to.top))) / one.height);
	const hit = (one: Element, x: number, y: number) => { const at = document.elementFromPoint(x, y); return Boolean(at && (one.contains(at) || at.contains(one) && at !== its && !at.contains(its))); };
	const [area, text, lines, save] = [its.querySelector('textarea'), its.querySelector('.same span')?.firstChild, its.querySelector<HTMLElement>('.lines'), its.querySelector('.save button')];
	let line: number | undefined;
	if (area && text && lines) {
		const from = Math.min(area.selectionStart, (text.textContent?.length ?? 1) - 1);
		const range = document.createRange();
		range.setStart(text, from);
		range.setEnd(text, from + 1);
		const at = range.getClientRects()[0];
		if (at) line = seen(at, lines.getBoundingClientRect());
	}
	let arrow = 'none';
	if (save) {
		const at = save.getBoundingClientRect();
		const middle = at.left + at.width / 2;
		arrow = `${seen(at)}%${hit(save, middle, at.top + 3) && hit(save, middle, at.bottom - 3) ? '' : ' COVERED'} ${Math.round(at.top - a.top)}–${Math.round(at.bottom - a.top)}`;
	}
	const told = [...its.querySelectorAll<HTMLElement>('p[role="alert"], p[role="status"]')].filter((one) => !one.classList.contains('sr-only') && one.textContent?.trim()).map((one) => {
		const at = one.getBoundingClientRect();
		return { is: one.getAttribute('role'), seen: at.height ? seen(at) : 0, lines: Math.round(at.height / Number.parseFloat(getComputedStyle(one).lineHeight)), high: Math.round(at.height), cut: one.scrollWidth > one.clientWidth + 1, from: Math.round(at.top - a.top) };
	});
	const head = its.querySelector('header');
	const talk = its.querySelector('.talk');
	const feet = [...its.querySelectorAll('.foot')].map((one) => one.getBoundingClientRect().top);
	const words = talk && Math.round(Math.min(a.bottom, talk.getBoundingClientRect().bottom, ...feet) - Math.max(a.top, talk.getBoundingClientRect().top, head?.getBoundingClientRect().bottom ?? 0));
	return { high: Math.round(a.height * 10) / 10, outer: its.scrollHeight - its.clientHeight, at: Math.round(its.scrollTop), line, arrow, told, written: lines && Math.round(lines.clientHeight), short: Boolean(its.querySelector('.field.short')), head: head && seen(head.getBoundingClientRect()), words };
});
/** Whether all that's to hold does. */
function holds({ check }: Kit, now: Awaited<ReturnType<typeof lowest>>, when: string) {
	if (!now) return check(false, `${when}: it is gone`);
	check(!now.short || now.at === 0, `${when}: the box itself is scrolled ${now.at}`);
	check((now.line ?? 0) > 95, `${when}: the line is ${now.line}% in sight`);
	check(/^(99|100)% \d/.test(now.arrow), `${when}: the arrow is ${now.arrow}`);
	const isBoth = now.told.length > 1;
	for (const one of now.told) {
		if (isBoth && now.high < 50 && one.is === 'status') continue;
		check(one.seen > 94, `${when}: what is said (${one.is}) is ${one.seen}% in sight`);
		check(!one.cut || now.high < 67, `${when}: what is said (${one.is}) is cut to a line`);
	}
}
const edits = async (page: Page) => {
	await popover(page).getByRole('button', { name: 'More actions' }).first().click();
	await page.getByRole('menuitem', { name: 'Edit' }).click();
	await field(page).waitFor();
	await still(page, 450);
};
const refused = async (page: Page) => { await page.route('**/comments/**', (route) => (route.request().method() === 'GET' ? route.continue() : route.abort())); };
for (const size of ['desktop', 'tablet'] as const) for (const says of ['nothing', 'a failure', 'a note', 'a note and a failure', 'closed'] as const) attempt('low', `${says} said under it, ${size}`, { size }, async (kit) => {
	const { page, app, tell, shot } = kit;
	await putAt(page, 'fourth', size === 'desktop' ? 250 : 420);
	await note(page, 'fourth');
	await edits(page);
	if (says.startsWith('a note')) {
		const was = await field(page).inputValue();
		await field(page).fill('Mine');
		await page.evaluate(async (was) => { await fetch('/prototypes/order/comments/comment-fourth', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ words: 'Said in another window meanwhile', was }) }); }, was);
		await field(page).press('Enter');
		await page.getByText(/^It was changed in another window/).first().waitFor();
		await still(page);
	}
	await field(page).fill('Mine 1\nMine 2\nMine 3\nMine 4\nMine 5\nMine 6');
	if (says.endsWith('failure')) { await refused(page); await field(page).press('Enter'); await page.getByText(/^Not saved/).first().waitFor(); }
	if (says === 'closed') { await app.stop(); await popover(page).locator('p[role="status"]').first().waitFor({ timeout: 25_000 }); }
	await still(page);
	const free = await lowest(page);
	tell(`with room: ${JSON.stringify(free)}`);
	holds(kit, free, 'with room');
	const down = async (by: number, key = 'ArrowDown') => { for (let n = 0; n < by; n++) await page.keyboard.press(key); };
	const look = async (when: string) => { await still(page, 150); const now = await lowest(page); tell(`${when}: ${JSON.stringify(now)}`); holds(kit, now, when); };
	for (const room of [] as number[]) {
		await force(page, room);
		await still(page, 250);
		await look(`${room}, as it gets there`);
		await shot(`${room}`);
		await page.keyboard.insertText('x');
		await look(`${room}, a letter at the end`);
		await down(3, 'ArrowUp');
		await page.keyboard.insertText('y');
		await look(`${room}, a letter three up`);
		await down(5, 'ArrowUp');
		await page.keyboard.insertText('z');
		await look(`${room}, a letter on the first`);
		await down(9);
		await page.keyboard.insertText('w');
		await look(`${room}, back at the end`);
	}
	await force(page);
	await still(page, 250);
	await look('with room again');
});
// --- What's written opens where a whole field fits, and stays there.
for (const [size, from] of [['desktop', 130], ['desktop', 150], ['tablet', 170], ['tablet', 200]] as const) for (const what of ['Reply', 'Edit'] as const) attempt('press', `read under its part, then ${what}, ${size}, its part ends ${from} over the foot`, { size, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	const { stage } = await read(page);
	{ const { box } = await middle(page, parts.fourth); await putAt(page, 'fourth', stage.height - from - box.height); }
	await note(page, 'fourth');
	const first = await read(page, 'fourth');
	tell(`read: ${says(first)}`);
	check(sideOf(first) === due(first, false), `read, it is ${sideOf(first)}, not ${due(first, false)}`);
	await shot('read');
	await watch(page);
	if (what === 'Reply') await reply(page); else await edits(page);
	await still(page, 500);
	const now = await read(page, 'fourth');
	tell(`pressed: ${says(now)}`);
	check(sideOf(now) === 'over', `pressed, it is ${sideOf(now)}`);
	await field(page).fill('');
	for (let n = 1; n <= 6; n++) { if (n > 1) await page.keyboard.press('Shift+Enter'); await page.keyboard.insertText(`Line ${n} of six`); await still(page, 100); holds(kit, await lowest(page), `line ${n}`); }
	const way = await pathOf(page);
	const part = now.part?.y ?? 0;
	const by = way.map((one) => (Number(one.split(',')[1]?.split('+')[0]) >= part ? 'under' : 'over')).filter((one, n, all) => one !== all[n - 1]);
	tell(`six lines: ${says(await read(page, 'fourth'))}; by way of ${some(way)}`);
	check(by.length < 3, `it moved ${by.join(', ')}`);
	await shot();
});
for (const size of ['lower', 'flat'] as const) for (const y of [60, 150, 240]) for (const what of ['new', 'reply', 'edit'] as const) attempt(size, `a 420 px window${size === 'flat' ? ', by touch' : ''}, ${what}, its part at ${y}`, { size, keys: size === 'flat', replies: what === 'new' ? 0 : 3 }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	if (what === 'new') await begin(page, 'fourth'); else { await note(page, 'fourth'); if (what === 'reply') await reply(page); else await edits(page); }
	if (size === 'flat') await keyboard(page, 400);
	const look = async (when: string) => { await still(page, 200); const now = await lowest(page); tell(`${when}: ${JSON.stringify(now)}`); holds(kit, now, when); };
	await look('as it opens');
	await shot('open');
	await field(page).fill('');
	await watch(page);
	for (let n = 1; n <= 6; n++) { if (n > 1) await page.keyboard.press('Shift+Enter'); await page.keyboard.insertText(`Line ${n} of six`); await look(`line ${n}`); }
	tell(`six lines: ${says(await read(page, 'fourth'))}; by way of ${some(await pathOf(page))}`);
	await page.route('**/comments**', (route) => (route.request().method() === 'GET' ? route.continue() : route.abort()));
	await page.route('**/comments/**', (route) => (route.request().method() === 'GET' ? route.continue() : route.abort()));
	await page.keyboard.press('Enter');
	await page.getByText(/^Not saved/).first().waitFor();
	await look('not saved');
	await shot();
	await page.keyboard.insertText('x');
	await look('a letter after that');
	for (let n = 0; n < 5; n++) await page.keyboard.press('ArrowUp');
	await page.keyboard.insertText('y');
	await still(page, 200);
	const up = await lowest(page);
	tell(`the first line: ${JSON.stringify(up)}`);
	check((up?.line ?? 0) > 95, `the first line is ${up?.line}% in sight`);
	for (let n = 0; n < 6; n++) await page.keyboard.press('ArrowDown');
	await page.keyboard.insertText('z');
	await still(page, 200);
	const back = await lowest(page);
	tell(`the last again: ${JSON.stringify(back)}`);
	check((back?.line ?? 0) > 95, `the last line again is ${back?.line}% in sight`);
	check(/^(99|100)% \d/.test(back?.arrow ?? ''), `the last again: the arrow is ${back?.arrow}`);
});
// --- A line further up out of sight as the box got lower: does the next letter bring it back, by a real key and as text put in?
for (const [to, from] of [[300, 120], [420, 150]] as const) for (const how of ['a key', 'text put in'] as const) attempt('letter', `the first of six lines being changed, the window made ${to} high, then ${how}`, { size: 'desktop' }, async ({ page, tell, check, shot }) => {
	await putAt(page, 'fourth', from);
	await begin(page, 'fourth');
	for (let n = 1; n <= 6; n++) { if (n > 1) await page.keyboard.press('Shift+Enter'); await page.keyboard.insertText(`Line ${n} of six`); }
	await refused(page);
	await page.route('**/comments**', (route) => (route.request().method() === 'GET' ? route.continue() : route.abort()));
	await page.keyboard.press('Enter');
	await page.getByText(/^Not saved/).first().waitFor();
	for (let n = 0; n < 5; n++) await page.keyboard.press('ArrowUp');
	await still(page, 200);
	tell(`at first: ${JSON.stringify(await lowest(page))}`);
	for (let n = 1; n <= 5; n++) { await page.setViewportSize({ width: 1280, height: Math.round(800 + ((to - 800) * n) / 5) }); await page.waitForTimeout(30); }
	await still(page, 500);
	tell(`made lower: ${JSON.stringify(await lowest(page))}`);
	for (const nth of ['a letter', 'another']) {
		if (how === 'a key') await page.keyboard.press('x'); else await page.keyboard.insertText('x');
		await still(page, 250);
		const now = await lowest(page);
		tell(`${nth}: ${JSON.stringify(now)}`);
		check((now?.line ?? 0) > 95, `${nth}: the line is ${now?.line}% in sight, in a box ${now?.high} high`);
	}
	await shot();
});
// --- What's posted of where it opens, and of a short window in the dark.
for (const [size, dark] of [['desktop', false], ['desktop', true], ['tablet', false]] as const) attempt('first', `the first line of a new comment low down, ${size}${dark ? ', dark' : ''}`, { size, long: true, dark }, async ({ page, tell, shot }) => {
	const { stage } = await read(page);
	{ const { box } = await middle(page, parts.fourth); await putAt(page, 'fourth', stage.height - 84 - box.height); }
	await begin(page, 'fourth', 'Say how many are left');
	tell(`${says(await read(page, 'fourth'))}`);
	await shot();
	await watch(page);
	for (let n = 2; n <= 6; n++) { await page.keyboard.press('Shift+Enter'); await page.keyboard.insertText(`Line ${n} of six`); await still(page, 80); }
	tell(`six lines: by way of ${some(await pathOf(page))}`);
	await shot('six');
});
attempt('first', 'a 420 px window, a reply not saved, dark', { size: 'lower', replies: 3, dark: true }, async ({ page, tell, shot }) => {
	await putAt(page, 'fourth', 150);
	await note(page, 'fourth');
	await shot('read');
	await reply(page);
	await field(page).fill('Line 1 of six\nLine 2 of six\nLine 3 of six\nLine 4 of six\nLine 5 of six\nLine 6 of six');
	await refused(page);
	await page.keyboard.press('Enter');
	await page.getByText(/^Not saved/).first().waitFor();
	await still(page, 300);
	tell(JSON.stringify(await lowest(page)));
	await shot();
});
// Real ones, typed in down there, and what's scrolled away from as the window changes.
for (const from of [57, 84, 112]) attempt('low', `six lines typed where its part ends ${from} over the foot, then a failure`, { size: 'desktop', long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	const { stage } = await read(page);
	{ const { box } = await middle(page, parts.fourth); await putAt(page, 'fourth', stage.height - from - box.height); }
	await begin(page, 'fourth');
	await watch(page);
	for (let n = 1; n <= 6; n++) { if (n > 1) await page.keyboard.press('Shift+Enter'); await page.keyboard.insertText(`Line ${n} of six`); await still(page, 80); holds(kit, await lowest(page), `line ${n}`); }
	tell(`six lines: ${JSON.stringify(await lowest(page))}; by way of ${some(await pathOf(page))}`);
	await popover(page).evaluate((node) => { const one = node.querySelector('.lines'); if (one) (window as never as Ways).put(one, 20); });
	await still(page);
	const away = () => popover(page).evaluate((node) => { const one = node.querySelector('.lines'); return one ? Math.round((window as never as Ways).fromEnd(one)) : -1; });
	const was = await away();
	for (const height of [796, 790, 800]) { await page.setViewportSize({ width: 1280, height }); await still(page, 350); const now = await away(); tell(`${height} high: ${was} from its end, then ${now}`); check(now > 8 || was < 8, `${height} high: it went back to the end`); }
	await page.keyboard.insertText('!');
	await still(page);
	holds(kit, await lowest(page), 'a letter after scrolling away');
	await page.route('**/comments', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
	await page.keyboard.press('Enter');
	await page.getByText(/^Not saved/).first().waitFor();
	await still(page, 500);
	const now = await lowest(page);
	tell(`not saved: ${JSON.stringify(now)}; ${says(await read(page, 'fourth'))}`);
	holds(kit, now, 'not saved');
	await shot();
	await page.keyboard.insertText('?');
	await still(page);
	holds(kit, await lowest(page), 'a letter after that');
});
// --- The top row of a long talk, and a failure said twice.
for (const [size, y] of [['lower', 150], ['lower', 240], ['low', 180], ['desktop', 330], ['tablet', 420]] as const) attempt('top', `a long talk opened, ${size}, its part at ${y}`, { size, replies: 3 }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	await note(page, 'fourth');
	const look = async (when: string) => {
		const now = await lowest(page);
		tell(`${when}: ${JSON.stringify(now)}`);
		if (!now) return check(false, `${when}: it is gone`);
		check((now.words ?? 0) >= 38 || now.high < 100, `${when}: ${now.words} px of words`);
		check((now.head ?? 0) > 98 || (now.words ?? 0) < 60, `${when}: the top row is ${now.head}% in sight over ${now.words} px of words`);
	};
	await look('as it opens');
	await shot();
	for (const room of [340, 243, 200, 170, 150, 140]) { await force(page, room); await still(page, 200); await look(`${room}`); if ([243, 140].includes(room)) await shot(`${room}`); }
	await force(page);
	await still(page, 200);
	await look('with room again');
	await popover(page).getByRole('button', { name: 'More actions' }).first().click();
	const item = page.getByRole('menuitem', { name: 'Edit' });
	check(await item.evaluate((node) => { const at = node.getBoundingClientRect(); const top = document.elementFromPoint(at.left + 20, at.top + at.height / 2); return Boolean(top && node.contains(top)); }), 'its menu is under something');
	await shot('menu');
});
for (const [size, y] of [['lower', 150], ['desktop', 330]] as const) attempt('top', `not resolved, then not deleted, ${size}`, { size, replies: 3 }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	await note(page, 'fourth');
	await refused(page);
	await popover(page).evaluate((node) => { const its = window as never as { told: number }; its.told = 0; new MutationObserver((all) => { for (const { addedNodes } of all) for (const one of addedNodes) if (one instanceof Element && one.matches('[role="alert"]')) its.told++; }).observe(node, { childList: true, subtree: true }); });
	const told = () => page.evaluate(() => (window as never as { told: number }).told);
	const resolve = popover(page).getByRole('button', { name: /^Resolve/ }).first();
	const looks = async (when: string, n: number) => { await still(page, 400); const now = await lowest(page); tell(`${when}: ${JSON.stringify(now)}, said ${await told()} times`); check((now?.told[0]?.seen ?? 0) > 94, `${when}: it is ${now?.told[0]?.seen}% in sight`); check((await told()) >= n, `${when}: said ${await told()} times, not ${n}`); };
	await resolve.click();
	await page.getByText(/^Not resolved/).first().waitFor();
	await looks('not resolved', 1);
	await shot();
	await resolve.click();
	await looks('nor the second time', 2);
	await popover(page).evaluate((node) => { const { put } = window as never as Ways; put(node, 0); const talk = node.querySelector('.talk'); if (talk) put(talk, 0); });
	await still(page);
	await popover(page).getByRole('button', { name: 'More actions' }).first().click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await page.getByText(/^Not deleted/).first().waitFor();
	await looks('nor deleted, scrolled up', 3);
	await shot('deleted');
});
// A box shrunk by its room gives way to another half-written one, which chooses its side by all of its height.
attempt('low', 'six lines low down, then straight to a half-written reply in the middle', { size: 'desktop', long: true, replies: 1 }, async (kit) => {
	const { page, tell, check, shot } = kit;
	const { stage } = await read(page);
	await putAt(page, 'second', 330);
	await note(page, 'second');
	await reply(page);
	await field(page).fill('Half 1\nHalf 2\nHalf 3\nHalf 4');
	await page.getByRole('textbox', { name: /^Message to/ }).click();
	await field(page).waitFor({ state: 'detached' });
	const { box } = await middle(page, parts.fourth);
	await putAt(page, 'fourth', stage.height - 84 - box.height);
	await begin(page, 'fourth');
	for (let n = 1; n <= 6; n++) { if (n > 1) await page.keyboard.press('Shift+Enter'); await page.keyboard.insertText(`Line ${n} of six`); }
	await still(page);
	tell(`six lines: ${JSON.stringify(await lowest(page))}`);
	await pinOf(page, 'second').evaluate((node) => (node as HTMLElement).click());
	await still(page, 700);
	const now = await read(page, 'second');
	tell(`the other: ${says(now)}`);
	check(sideOf(now) === due(now, false), `it is ${sideOf(now)}, not ${due(now, false)}`);
	await shot();
});
// The prototype smaller than the area, a part at its very top, and the keyboard slides it down: near as much room on both sides.
for (const less of [-8, 8, 20, 36, 60]) attempt('slid', `a tablet at Phone size, the part at its top, ${less} px less under it than over it`, { size: 'tablet', replies: 0, keys: true, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await pickSize(page, 'Phone');
	await still(page, 700);
	const frame = await page.locator('.screen iframe:not([inert])').boundingBox();
	const { stage, high } = await read(page);
	if (!frame) return check(false, 'no prototype');
	await putAt(page, 'fourth', frame.y - stage.y);
	const { box: at } = await middle(page, parts.fourth);
	tell(`the prototype ${show(frame)}, the area ${show(stage)}, the part ${show(at)}`);
	await begin(page, 'fourth');
	const slides = Math.max(0, Math.round(frame.y + 12 - at.y));
	const over = at.y + slides - stage.y;
	await keyboard(page, Math.round(high - (at.y + slides + at.height + 24) - over + less));
	const now = await read(page, 'fourth');
	if (!now.part) return check(false, 'its part is gone');
	const [above, under] = [now.part.y - stage.y, footOf(now) - now.part.y - now.part.height - 24];
	const is = under < 218 && under < above ? 'over' : 'under';
	tell(`up: slid ${round(now.part.y - at.y)}, ${round(above)} over it and ${round(under)} under it, so ${is}; ${says(now)}`);
	check(Math.abs(now.part.y - at.y - slides) < 1.5 && slides > 8, `it slid ${round(now.part.y - at.y)}, not ${slides}`);
	check(sideOf(now) === is, `it is ${sideOf(now)}, not ${is}`);
	await shot();
	for (let n = 1; n <= 6; n++) { if (n > 1) await page.keyboard.press('Shift+Enter'); await page.keyboard.insertText(`Line ${n} of six`); }
	await still(page);
	const then = await read(page, 'fourth');
	tell(`six lines: ${says(then)}`);
	check(sideOf(then) === is, `six lines: it is ${sideOf(then)}, not ${is}`);
	shows(kit, then, 'six lines');
	await shot('six');
});
// Read further up, then written in: it goes to its end, where the field and its arrow are.
for (const size of ['lower', 'short'] as const) for (const y of size === 'lower' ? [60, 150, 240] : [60, 150, 180, 240]) for (const what of ['edit', 'reply'] as const) attempt('up', `scrolled up to read, then ${what}, a ${size === 'short' ? '480 px window, by touch' : '420 px window'}, its part at ${y}`, { size, replies: 3, wordy: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	await note(page, 'fourth');
	await popover(page).evaluate((node) => { const { put } = window as never as Ways; const talk = node.querySelector('.talk'); if (talk) put(talk, 0); put(node, 0); });
	await still(page, 200);
	tell(`scrolled up: ${says(await read(page, 'fourth'))}, by ${(await read(page)).by}`);
	await shot('read');
	if (what === 'reply') await reply(page); else await edits(page);
	const look = async (when: string) => { const now = await lowest(page); const all = await read(page, 'fourth'); tell(`${when}: by ${all.by}; ${says(all)}; ${JSON.stringify(now)}`); check((all.line ?? 0) > 0.95 && all.arrow, `${when}: the line is ${Math.round((all.line ?? 0) * 100)}% in sight, the arrow ${all.arrow ? 'too' : 'is not'}`); check(all.focused, `${when}: the field has not the keyboard`); };
	await look('as it opens');
	await shot();
	await page.keyboard.insertText('x');
	await still(page, 200);
	await look('a letter');
});
// ===== What #29 asks: a box that knows how tall it may grow, and the strip.
const most = async (page: Page) => ((await isTouch(page)) ? 200 : 148);
const linesTo = (n: number) => Array.from({ length: n }, (_, at) => `Line ${at + 1} of many`).join('\n');
async function typed(page: Page, from: number, to: number) { for (let n = from; n <= to; n++) { if (n > 1) await page.keyboard.press('Shift+Enter'); await page.keyboard.insertText(`Line ${n} of man`); await page.keyboard.press('y'); await still(page, 60); } }
async function putEnds(page: Page, part: Part, from: number, keys = 0) { const { stage, high } = await read(page); const foot = Math.min(stage.y + stage.height, high - keys); const { box } = await middle(page, parts[part]); await putAt(page, part, foot - stage.y - from - box.height); }
const caretAt = (page: Page) => field(page).evaluate((node) => (node as HTMLTextAreaElement).selectionStart);
const runs = (all: string[]) => all.filter((one, n) => one !== all[n - 1]);
const startOf = async (page: Page, what: 'new' | 'reply' | 'edit', part: Part = 'fourth') => { if (what === 'new') return begin(page, part); await note(page, part); if (what === 'reply') await reply(page); else await edits(page); };
const footNow = (page: Page) => page.evaluate(() => {
	const its = [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-tg-popover-surface], .sheet')].find((one) => /comment/i.test(one.getAttribute('aria-label') ?? ''));
	const of = (name: string) => its?.querySelector(name)?.getBoundingClientRect();
	const [box, save, fields, lines, said] = [its?.getBoundingClientRect(), of('.save button'), of('.field'), of('.lines'), its?.querySelector('.same span')];
	if (!its || !box || !save || !fields || !lines || !said) return;
	const r = (n: number) => Math.round(n * 10) / 10;
	const seen = [...said.getClientRects()].filter((one) => one.bottom > lines.top + 1 && one.top < lines.bottom - 1);
	const covered = Math.max(0, ...seen.map((one) => (Math.min(one.right, save.right) - Math.max(one.left, save.left) > 1 ? Math.min(one.bottom, lines.bottom, save.bottom) - Math.max(one.top, lines.top, save.top) : 0)));
	return { under: r(box.bottom - save.bottom), inField: r(fields.bottom - save.bottom), overIt: r(save.top - lines.bottom), covered: r(covered), end: save.left - box.left < box.right - save.right ? 'left' : 'right', told: getComputedStyle(its).getPropertyValue('--tg-grows-to'), box: r(box.height), field: r(fields.height), lines: r(lines.height), save: r(save.height), head: r(of('header')?.height ?? 0), long: Boolean(its.querySelector('.field.long')) };
});
for (const size of ['desktop', 'tablet', 'flat'] as const) attempt('grown', `how tall it gets, ${size}`, { size, long: true }, async (kit) => {
	const { page, tell, check } = kit;
	await putAt(page, 'fourth', 120);
	await begin(page, 'fourth');
	const told = await most(page);
	let tallest = 0;
	for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 9, 14]) {
		await field(page).fill(n ? linesTo(n) : '');
		await still(page, 200);
		const [now, foot] = [await read(page, 'fourth'), await footNow(page)];
		tallest = Math.max(tallest, now.box?.height ?? 0);
		tell(`${n}: ${says(now)}; ${JSON.stringify(foot)}`);
		check(isWhole(now) && sideOf(now) === 'under', `${n} lines: it is ${sideOf(now)}, ${isWhole(now) ? 'whole' : 'cut'}`);
	}
	await field(page).fill(wide(8));
	await still(page, 200);
	tallest = Math.max(tallest, (await read(page)).box?.height ?? 0);
	tell(`the tallest ${tallest}, told ${told}`);
	check(tallest <= told && tallest > told - 4, `it gets ${tallest}, and the kit is told ${told}`);
});
const arab = 'قل كم بقي منها، واجعلها رمادية عندما لا يبقى شيء منها. ';
for (const [size, keys] of [['phone', 0], ['phone', 336], ['small', 300], ['tablet', 420], ['tablet', 0], ['beside', 0], ['desktop', 0]] as const) for (const way of ['ltr', 'rtl'] as const) attempt('strip', `${size}${keys ? ', the keyboard up' : ''}, ${way}`, { size, keys: true, long: true, ...(['phone', 'small'].includes(size) && { path: '/open/order' }) }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', 150);
	await begin(page, 'fourth');
	if (keys) await keyboard(page, keys);
	const touch = await isTouch(page);
	for (const n of [4, 5, 6, 9]) {
		await field(page).fill(way === 'rtl' ? Array.from({ length: n }, () => arab.slice(0, 28)).join('\n') : linesTo(n));
		await still(page, 250);
		const now = await footNow(page);
		tell(`${n} lines: ${JSON.stringify(now)}`);
		check(now && now.under <= (touch ? 18 : 9), `${n} lines: ${now?.under} px under the arrow`);
		check(now && now.covered < 5, `${n} lines: the arrow covers ${now?.covered} px of a line`);
		check(now?.end === (way === 'rtl' ? 'left' : 'right'), `${n} lines: the arrow is at the ${now?.end}`);
		if (n === 6) await shot('six', keys ? { x: 0, y: 0, width: page.viewportSize()?.width ?? 0, height: (page.viewportSize()?.height ?? 0) - keys } : undefined);
	}
	await field(page).fill(way === 'rtl' ? arab.repeat(9).trim() : wide(6));
	await still(page, 250);
	for (const where of ['end', 'middle', 'top'] as const) {
		await page.evaluate((where) => { const one = document.querySelector<HTMLElement>('.field .lines'); if (one) one.scrollTop = { end: 1e6, middle: 41, top: 0 }[where]; }, where);
		await still(page, 120);
		const now = await footNow(page);
		tell(`words that wrap, at the ${where}: ${JSON.stringify(now)}`);
		check(now && now.under <= (touch ? 18 : 9) && now.covered < 5, `at the ${where}: ${now?.under} px under the arrow, ${now?.covered} of a line covered`);
		if (where === 'middle') await shot('scrolled');
	}
	await page.keyboard.insertText('.');
	await still(page, 150);
	shows(kit, await read(page), 'a letter');
});
for (const [size, keys] of [['desktop', 0], ['tablet', 420], ['tablet', 0]] as const) for (const from of [40, 84, 150]) for (const saves of [true, false]) attempt('grows', `${size}${keys ? ', the keyboard up' : ''}, its part ends ${from} over the foot${saves ? '' : ', not saved at three lines'}`, { size, keys: true, long: true }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putEnds(page, 'fourth', from, keys);
	await begin(page, 'fourth');
	if (keys) await keyboard(page, keys);
	const first = await read(page, 'fourth');
	tell(`no words: ${says(first)}`);
	check(sideOf(first) === 'over', `it opens ${sideOf(first)}`);
	const foot = (first.box?.y ?? 0) + (first.box?.height ?? 0);
	await watch(page);
	for (let n = 1; n <= 9; n++) {
		await typed(page, n, n);
		await still(page, 100);
		if (n === 3 && !saves) {

			let [stopped, sent] = [0, 0];
			page.on('request', (request) => { if (request.method() === 'POST' && /comments/.test(request.url())) sent++; });
			await page.route('**/comments', (route) => { if (route.request().method() !== 'POST') return route.continue(); stopped++; return route.abort(); });
			setTimeout(() => tell(`the save: sent ${sent}, stopped by the try ${stopped}`), 3000);
			await page.keyboard.press('Enter');
			await page.getByText(/^Not saved/).first().waitFor();
			await still(page, 300);
		}
		const now = await read(page, 'fourth');
		const at = (now.box?.y ?? 0) + (now.box?.height ?? 0);
		if ([1, 3, 6, 9].includes(n)) tell(`${n}: ${says(now)}`);
		check(sideOf(now) === 'over' && isWhole(now), `${n} lines: ${sideOf(now)}, ${isWhole(now) ? 'whole' : 'cut short'}`);
		check(Math.abs(at - foot) < 1.5, `${n} lines: its foot went from ${round(foot)} to ${round(at)}`);
		inArea(kit, now, `${n} lines`);
		shows(kit, now, `${n} lines`);
	}
	if (!saves) {
		await page.keyboard.press('Enter');
		await still(page, 700);
		const now = await read(page, 'fourth');
		tell(`not saved again: ${says(now)}`);
		check(sideOf(now) === 'over' && isWhole(now), 'not saved again: it moved or is cut short');
		shows(kit, now, 'not saved again');
	}
	tell(`by way of ${some(await pathOf(page))}`);
	await shot();
});
for (const [size, keys] of [['desktop', 0], ['tablet', 0], ['tablet', 420]] as const) for (const more of [3, -4]) attempt('under', `${size}${keys ? ', the keyboard up' : ''}, ${more > 0 ? 'just room for all of it under' : 'a little less than that'}`, { size, keys: true, long: true }, async (kit) => {
	const { page, tell, check } = kit;
	await putEnds(page, 'fourth', (await most(page)) + 18 + more, keys);
	await begin(page, 'fourth');
	if (keys) await keyboard(page, keys);
	const side = more > 0 ? 'under' : 'over';
	for (let n = 0; n <= 9; n++) {
		if (n) await typed(page, n, n);
		const now = await read(page, 'fourth');
		if (n % 3 === 0) tell(`${n}: ${says(now)}`);
		check(sideOf(now) === side && isWhole(now), `${n} lines: ${sideOf(now)}, ${isWhole(now) ? 'whole' : 'cut short'}`);
		shows(kit, now, `${n} lines`);
	}
});
const lifts = [
	...[200, 215, 230].map((y) => ({ size: 'flat', keys: 400, y, what: 'new', replies: 0 }) as const),
	...[330, 350, 365, 380, 420].flatMap((y) => (['reply', 'edit'] as const).slice(0, y === 330 ? 2 : 1).map((what) => ({ size: 'tablet', keys: 420, y, what, replies: 3 }) as const)),
	{ size: 'flat', keys: 400, y: 200, what: 'reply', replies: 3 } as const,
];
for (const { size, keys, y, what, replies } of lifts) for (const up of [0, 2]) attempt('lifts', `${size}, ${what}, its part at ${y}, the caret ${up ? 'two lines up' : 'at the end'}`, { size, keys: true, long: true, replies }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	await startOf(page, what);
	await keyboard(page, keys);
	await field(page).fill('');
	await typed(page, 1, 7);
	for (let n = 0; n < up; n++) await page.keyboard.press('ArrowUp');
	await still(page, 250);
	const first = await read(page, 'fourth');
	const caret = await caretAt(page);
	tell(`written: ${says(first)}`);
	await board(page, keys); await shot('up'); await board(page, 0);
	let was = first;
	let [words, at] = [first.words, caret];
	for (const [turn, to] of [['put away', 0], ['up again', keys], ['away again', 0]] as const) {
		await watch(page);
		await keyboard(page, to);
		await still(page, 400);
		const now = await read(page, 'fourth');
		tell(`${turn}: ${says(now)}; the caret's line ${Math.round((now.caret ?? 0) * 100)}%; by way of ${some(await pathOf(page))}`);
		inArea(kit, now, turn);
		check(now.words === words, `${turn}: its words changed`);
		check((await caretAt(page)) === at && now.focused, `${turn}: the caret went`);
		check((now.caret ?? 0) > 0.9 && now.arrow, `${turn}: the caret's line ${Math.round((now.caret ?? 0) * 100)}%, the arrow ${now.arrow ? 'in' : 'OUT OF'} sight`);
		if (!to) check(isWhole(now), `${turn}: it is ${sideOf(now)}, cut short`);
		if (turn === 'put away') {
			if (!isWhole(was)) tell(`cut short ${sideOf(was)} its part before, now ${sideOf(now)}`);
			await shot('down');
			await page.keyboard.press('z');
			await still(page, 200);
			const then = await read(page, 'fourth');
			check(then.box?.y === now.box?.y && isWhole(then), 'a letter after that: it moved');
			[words, at] = [then.words, await caretAt(page)];
		}
		was = now;
	}
});
for (const y of [190, 200, 215]) for (const words of [2, 7]) attempt('row', `a keyboard's row of words goes and comes, ${words} lines, its part at ${y}`, { size: 'flat', keys: true, long: true }, async (kit) => {
	const { page, tell, check } = kit;
	await putAt(page, 'fourth', y);
	await begin(page, 'fourth');
	await keyboard(page, 400);
	await typed(page, 1, words);
	const first = await read(page, 'fourth');
	tell(`written: ${says(first)}`);
	for (const keys of [355, 400, 345, 400]) {
		await keyboard(page, keys);
		const now = await read(page, 'fourth');
		tell(`${keys}: ${says(now)}`);
		check(sideOf(now) === sideOf(first), `${keys} high: it went from ${sideOf(first)} to ${sideOf(now)}`);
		shows(kit, now, `${keys} high`);
	}
});
/** Notes the side at each step, and what's wrong there once. */
function follows(kit: Kit, words?: string, isHeld = false) {
	const went: string[] = [];
	const wrong = new Set<string>();
	return {
		look: async (when: string) => {
			const now = await read(kit.page, 'fourth');
			const is = sideOf(now);
			if (went.at(-1) !== is) kit.tell(`${when}: ${says(now)}`);
			went.push(is);
			if (now.words !== words) wrong.add('its words changed');
			if (!now.focused && !isHeld) wrong.add('the field lost the keyboard');
			if (now.box && now.box.y < now.stage.y + 7) wrong.add(`it left the area at ${when}`);
		},
		done: (what: string) => {
			const sides = runs(went.filter((one) => one === 'over' || one === 'under'));
			kit.tell(`${what}: ${runs(went).join(', ')}`);
			kit.check(sides.length < 3, `${what}: it went ${sides.join(', ')}`);
			for (const one of wrong) kit.check(false, `${what}: ${one}`);
			went.length = 0;
			wrong.clear();
		},
	};
}
/** Its words, its caret and its place once it's all over. */
async function endsWell(kit: Kit, caret: number, isHeld = false) {
	const last = await read(kit.page, 'fourth');
	kit.tell(`at last: ${says(last)}`);
	if (isHeld) kit.check((last.line ?? 0) > 0.95 && last.arrow, 'at last: its foot is not in sight'); else shows(kit, last, 'at last');
	inArea(kit, last, 'at last');
	kit.check((await caretAt(kit.page)) === caret, 'the caret went');
	kit.check(!(await watched(kit.page)).includes('none'), 'it went for a moment');
}
for (const [what, y, n] of [['new', 150, 2], ['new', 250, 7], ['new', 400, 7], ['new', 560, 2], ['new', 560, 7], ['reply', 250, 7], ['reply', 400, 7]] as const) attempt('cross', `the window lower and taller, ${what}, ${n} lines, its part at ${y}`, { size: 'desktop', long: true, replies: what === 'new' ? 0 : 3 }, async (kit) => {
	const { page, shot } = kit;
	await putAt(page, 'fourth', y);
	await startOf(page, what);
	await typed(page, 1, n);
	const caret = await caretAt(page);
	const { look, done } = follows(kit, (await read(page)).words);
	await watch(page);
	await look('at first');
	for (let high = 780; high >= 400; high -= 20) { await page.setViewportSize({ width: 1280, height: high }); await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))); await still(page, 70); await look(`${high} high`); }
	done('lower');
	await shot('low');
	for (let high = 420; high <= 800; high += 20) { await page.setViewportSize({ width: 1280, height: high }); await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))); await still(page, 70); await look(`${high} high`); }
	done('taller');
	await still(page);
	await endsWell(kit, caret);
});
for (const [y, n] of [[250, 2], [250, 7], [560, 7]] as const) attempt('cross', `the divider over its part and back, ${n} lines, its part at ${y}`, { size: 'desktop', long: true }, async (kit) => {
	const { page, shot } = kit;
	await putAt(page, 'fourth', y);
	await begin(page, 'fourth');
	await typed(page, 1, n);
	const caret = await caretAt(page);
	const { look, done } = follows(kit, (await read(page)).words, true);
	await watch(page);
	const drag = await hold(page);
	for (let to = 0; to <= 700; to += 100) { await drag(to); await look(`the divider ${to}`); }
	done('over it');
	await shot('over');
	for (let to = 600; to >= -300; to -= 100) { await drag(to); await look(`the divider ${to}`); }
	done('back');
	await drag(0);
	await page.mouse.up();
	await still(page);
	await endsWell(kit, caret, true);
});
for (const [edge, y] of [['top', 200], ['bottom', 560], ['bottom', 400]] as const) attempt('cross', `zoomed past the ${edge} edge and back, seven lines, its part at ${y}`, { size: 'desktop', long: true }, async (kit) => {
	const { page, shot } = kit;
	await putAt(page, 'fourth', y);
	await begin(page, 'fourth');
	await typed(page, 1, 7);
	const first = await read(page, 'fourth');
	const caret = await caretAt(page);
	const { look, done } = follows(kit, first.words);
	const { stage } = first;
	await watch(page);
	await page.mouse.move((first.part?.x ?? 0) + 20, edge === 'top' ? stage.y + stage.height - 12 : stage.y + 12);
	await page.keyboard.down('Control');
	for (let n = 0; n < 24; n++) { await page.mouse.wheel(0, -30); await still(page, 70); await look(`zoomed ${n + 1}`); }
	done('in');
	await shot('in');
	for (let n = 0; n < 26; n++) { await page.mouse.wheel(0, 30); await still(page, 70); await look(`back ${n + 1}`); }
	await page.keyboard.up('Control');
	done('out');
	await still(page, 500);
	await endsWell(kit, caret);
});
/** A stand-in for the keyboard, only while it's drawn: what it covers is out of the box's area already. */
const board = (page: Page, keys: number) => page.evaluate((keys) => {
	document.querySelector('#board')?.remove();
	if (!keys) return;
	const one = document.createElement('div');
	one.id = 'board';
	one.style.cssText = `position:fixed;z-index:9999;inset:auto 0 0;height:${keys}px;background:#d4d4d8;display:grid;place-items:center;font:500 20px system-ui,sans-serif;color:#52525b`;
	one.textContent = 'The tablet’s keyboard';
	document.body.append(one);
}, keys);
// A box cut short, up to the first line and back to the end.
for (const size of ['desktop', 'tablet'] as const) for (const saves of [true, false]) attempt('cut', `a box cut short, ${size}${saves ? '' : ', not saved'}`, { size, long: true }, async (kit) => {
	const { page, tell, check } = kit;
	await putAt(page, 'fourth', 150);
	await begin(page, 'fourth');
	await typed(page, 1, 6);
	if (!saves) { await page.route('**/comments', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue())); await page.keyboard.press('Enter'); await page.getByText(/^Not saved/).first().waitFor(); }
	for (const room of [110, 124, 141, 150, 163, 180]) {
		await force(page, room);
		await still(page, 250);
		const at = async (when: string) => { await still(page, 150); const now = await lowest(page); const all = await read(page, 'fourth'); tell(`${room}, ${when}: by ${now?.at} of ${now?.outer}; the line ${Math.round((all.caret ?? 0) * 100)}%, the arrow ${now?.arrow}`); check((all.caret ?? 0) > 0.95, `${room}, ${when}: the line is ${Math.round((all.caret ?? 0) * 100)}% in sight`); if (when !== 'the first line') check(/^(99|100)% \d/.test(now?.arrow ?? ''), `${room}, ${when}: the arrow is ${now?.arrow}`); };
		await page.keyboard.press('x');
		await at('at the end');
		for (let n = 0; n < 5; n++) await page.keyboard.press('ArrowUp');
		await page.keyboard.press('y');
		await at('the first line');
		for (let n = 0; n < 6; n++) await page.keyboard.press('ArrowDown');
		await page.keyboard.press('End');
		await page.keyboard.press('z');
		await at('the end again');
	}
});
// Scrolled up to read what was said, then typed in at the end: the arrow under it is in sight again.
for (const [size, y, keys] of [['tablet', 365, 420], ['flat', 200, 400], ['lower', 150, 0], ['phone', 200, 336]] as const) attempt('cut', `scrolled up to read, then a letter at the end, ${size}`, { size, keys: true, long: true, replies: 3, ...(size === 'phone' && { path: '/open/order' }) }, async (kit) => {
	const { page, tell, shot } = kit;
	await putAt(page, 'fourth', y);
	await startOf(page, 'reply');
	if (keys) await keyboard(page, keys);
	await typed(page, 1, 7);
	await page.evaluate(() => { const one = [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-tg-popover-surface], .sheet')].find((one) => /comment/i.test(one.getAttribute('aria-label') ?? '')); if (one) (window as never as Ways).put(one, 0); });
	await still(page);
	const up = await read(page, 'fourth');
	tell(`scrolled up ${round(up.by)}: ${says(up)}`);
	await page.keyboard.press('z');
	await still(page, 250);
	const now = await read(page, 'fourth');
	tell(`a letter: ${round(now.by)}: ${says(now)}`);
	shows(kit, now, 'a letter');
	await shot();
});
// ===== What the review found: a part the keyboard slid up, and slides back down as that goes.
type Went = { side: string; frames: number; from: number; to: number; tall: number[]; bar: number };
/** Notes, after each frame is drawn, on which side of its part the box is, however far that has slid. */
const slides = (page: Page, rest: Box) => page.evaluate((rest) => {
	const its = window as never as { went: Went[]; stopSliding: () => void };
	its.went = [];
	let isOn = true;
	const look = () => {
		if (!isOn) return;
		requestAnimationFrame(look);
		setTimeout(() => {
			const one = [...document.querySelectorAll('[role="dialog"][data-tg-popover-surface]')].find((one) => /comment/i.test(one.getAttribute('aria-label') ?? ''));
			const [box, ground, root, stage] = [one, document.querySelector('.ground'), document.querySelector('.markup'), document.querySelector('.stage')].map((one) => one?.getBoundingClientRect());
			if (!isOn || !ground || !root || !stage) return;
			const by = Math.round(ground.top - root.top);
			const side = !box ? 'gone' : box.top >= rest.y + rest.height + by - 1 ? 'under' : box.bottom <= rest.y + by + 1 ? 'over' : 'on';
			const tall = Math.round(box?.height ?? 0);
			const bar = Math.max(0, Math.round(stage.top + 7 - (box?.top ?? 1e4)));
			const last = its.went.at(-1);
			if (last?.side === side) { last.frames++; last.to = by; last.bar = Math.max(last.bar, bar); if (last.tall.at(-1) !== tall) last.tall.push(tall); }
			else its.went.push({ side, frames: 1, from: by, to: by, tall: [tall], bar });
		});
	};
	look();
	its.stopSliding = () => { isOn = false; };
}, rest);
const slidBy = (page: Page) => page.evaluate(() => { const its = window as never as { went: Went[]; stopSliding: () => void }; its.stopSliding(); return its.went; });
type Low = { size: 'flat' | 'tablet'; keys: number; y: number; what: 'reply' | 'edit' | 'new'; replies: number };
const lows: Low[] = [
	...[440, 500, 560, 640, 710].map((y): Low => ({ size: 'flat', keys: 400, y, what: 'reply', replies: 3 })),
	{ size: 'flat', keys: 400, y: 560, what: 'edit', replies: 3 },
	{ size: 'flat', keys: 400, y: 560, what: 'new', replies: 0 },
	...[740, 850, 960, 1050].map((y): Low => ({ size: 'tablet', keys: 420, y, what: 'reply', replies: 6 })),
	{ size: 'tablet', keys: 420, y: 960, what: 'new', replies: 0 },
];
for (const { size, keys, y, what, replies } of lows) attempt('slide', `${size}, ${what}, its part at ${y}`, { size, keys: true, long: true, replies }, async (kit) => {
	const { page, tell, check, shot } = kit;
	await putAt(page, 'fourth', y);
	const rest = (await middle(page, parts.fourth)).box;
	await startOf(page, what);
	tell(`no keyboard: ${says(await read(page, 'fourth'))}`);
	await keyboard(page, keys);
	await field(page).fill('');
	await typed(page, 1, 7);
	await still(page, 250);
	tell(`written: ${says(await read(page, 'fourth'))}`);
	for (const [turn, to] of [['put away', 0], ['up again', keys], ['away again', 0]] as const) {
		await slides(page, rest);
		await keyboard(page, to);
		await still(page, 300);
		const [now, went] = [await read(page, 'fourth'), await slidBy(page)];
		tell(`${turn}: ${says(now)}`);
		const way = went.map(({ side, frames, from, to, tall, bar }) => `${side} ${frames} (${from} to ${to}, ${tall.length > 5 ? `${tall[0]}…${tall.at(-1)}` : tall.join(' ')} tall${bar ? `, ${bar} OVER THE BAR` : ''})`);
		tell(`   on the way: ${way.join(' → ')}`);
		const sides = runs(went.map(({ side }) => side).filter((side) => side !== 'on'));
		check(sides.length <= 2, `${turn}: it went ${sides.join(' → ')}`);
		check(!went.some(({ bar }) => bar), `${turn}: it lay over the toolbar`);
		check((now.caret ?? 0) > 0.9 && now.arrow && now.focused, `${turn}: the caret's line ${Math.round((now.caret ?? 0) * 100)}%, the arrow ${now.arrow ? 'in' : 'OUT OF'} sight`);
		inArea(kit, now, turn);
		if (turn === 'put away') await shot('down');
	}
});
const sidesOf = (process.env.SIDES || 'before,after').split(',') as ('before' | 'was' | 'after')[];
const only = new RegExp(process.env.ONLY || '.');
const [part = 0, share = 1] = (process.env.PART ?? '0/1').split('/').map(Number);
const picked = Array.from({ length: Number(process.env.AGAIN || 1) }, (_, n) => tries.filter(({ group, name }) => only.test(`${group}: ${name}`)).filter((_, at) => at % share === part).map((one) => ({ ...one, name: n ? `${one.name}, again ${n}` : one.name }))).flat();
const said: Record<string, { group: string; before: string[]; was: string[]; after: string[] }> = {};
let wrong = 0;
const jobs = picked.flatMap((one, at) => sidesOf.map((side) => async () => {
	const { group, name, does, size = 'desktop', kind = 'one', path = '/', replies = 0, keys, late, long, dark, wordy } = one;
	const began = Date.now(); const heard: string[] = [];
	const no: string[] = [];
	const data = join(out, `data-${side}-${part}-${at}`);
	mkdirSync(data, { recursive: true });
	fill(data, kind);
	if (kind === 'one') talk(data, replies, wordy);
	if (long && kind === 'one') { const file = join(data, 'prototypes/order/versions/3.html'); writeFileSync(file, readFileSync(file, 'utf8').replace('</style>', '.wrap ul{padding-block:700px!important}</style>')); }
	writeFileSync(join(data, 'server.json'), JSON.stringify({ told: true }));
	const app = await run(kind, { code: { before: '../before', was: '../was', after: '.' }[side], data, isFilled: true });
	const page = await open(app, path, { ...widths[size], colorScheme: dark ? 'dark' : 'light' });
	const errors: string[] = [];
	page.on('pageerror', (error) => { if (!error.message.includes('ResizeObserver loop')) errors.push(error.message); });
	const slug = `${group}-${name}`.replace(/[^\w]+/g, '-');
	const shot = async (more = '', clip?: Box) => { await page.screenshot({ clip, path: join(out, 'pics', `${slug}${more && `-${more}`}-${engine}-${side}.jpg`), type: 'jpeg', quality: 88 }); };
	try {
		if (keys || late) {
			await page.addInitScript(({ keys, late }) => {
				if (late && window !== top) {
					// The page is slow to say what's there.
					const { postMessage } = MessagePort.prototype;
					MessagePort.prototype.postMessage = function (this: MessagePort, ...all: [never, never]) { setTimeout(() => postMessage.apply(this, all), 700); };
				}
				if (!keys || window !== top) return;
				const its = window as never as { keys?: number; scale?: number; panned?: number };
				const fake = new EventTarget();
				const by = () => its.scale ?? 1;
				const all = { offsetLeft: () => 0, offsetTop: () => its.panned ?? 0, scale: by, width: () => innerWidth / by(), height: () => (innerHeight - (its.keys ?? 0)) / by() };
				for (const [name, get] of Object.entries(all)) Object.defineProperty(fake, name, { get });
				Object.defineProperty(window, 'visualViewport', { value: fake });
			}, { keys, late });
			await page.reload();
		}
		await page.addInitScript(ways);
		await page.evaluate(ways);
		await inside(page).locator('h1').first().waitFor();
		await still(page, 500);
		await does({ page, app, side, tell: (what) => heard.push(what), shot, check: (is, what) => { if (!is) no.push(what); } });
	} catch (error) {
		no.push(`it stopped: ${(error as Error).message.split('\n').slice(0, 14).join(' ')}`);
		await shot('stopped').catch(() => undefined);
	}
	if (errors.length) no.push(`the page: ${errors.join(' · ')}`);
	heard.push(`${Math.round((Date.now() - began) / 1000)} s`); const key = `${group}: ${name}`;
	(said[key] ??= { group, before: [], was: [], after: [] })[side] = [...no.map((what) => `  NO  ${what}`), ...heard.map((what) => `      ${what}`)];
	if (no.length && side === 'after') wrong++;
	await page.context().close().catch(() => undefined);
	await app.stop();
}));
await all(jobs, Number(process.env.MOST || 5));
for (const [name, { before, was, after }] of Object.entries(said)) {
	const isWrong = after.some((line) => line.startsWith('  NO'));
	console.log(`${isWrong ? 'WRONG' : 'ok   '} ${name}`);
	console.log(['    after', ...after, '    was', ...was, '    before', ...before].join('\n'));
}
console.log(`\n${picked.length} tried in ${engine}, ${wrong} went wrong`);
if (wrong) process.exitCode = 1;
void pickSize;
await quit();
