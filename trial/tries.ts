// Commenting and drawing, tried as someone would: by mouse, keyboard, finger and pencil.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, button, frame, inside, type Kind, kept, middle, open, openB, out, quit, row, type Running, run, settled, widths } from './app.ts';

mkdirSync(join(out, 'failed'), { recursive: true });
const engine = process.env.BROWSER || 'chromium';
type Try = { name: string; kind: Kind; path: string; size: string; group: string; does: (page: Page, app: Running) => Promise<unknown> };
const tries: Try[] = []; let group = 'mouse';
const attempt = (name: string, does: Try['does'], more: Partial<Try> = {}) => tries.push({ name, does, group, kind: 'one', path: '/', size: 'desktop', ...more });
function check(is: unknown, what: string): asserts is { if (!is) throw new Error(what); }
const until = async (page: Page, what: string, is: () => Promise<unknown> | unknown, most = 50) => { for (let at = 0; at < most; at++) { if (await Promise.resolve(is()).catch(() => false)) return; await page.waitForTimeout(80); } throw new Error(`Not so: ${what}`); };
const field = (page: Page) => page.getByRole('textbox', { name: 'Your comment' });
const toggle = (page: Page) => page.locator('[data-commenting]');
const isOn = async (page: Page) => (await toggle(page).getAttribute('aria-pressed')) === 'true';
const glass = (page: Page) => page.locator('.glass');
const label = (page: Page) => page.locator('.marks em').allInnerTexts();
const drawnNow = (page: Page) => page.locator('.marks path').count();
type Line = { words: string; version: string; step: number; on: { name: string }[]; shape?: { box?: { x: number; width: number }; lines?: number[][][] } };
const saved = (app: Running, words: string) => (kept(app, 'comments.json') as Line[]).find((one) => one.words === words);
const save = async (page: Page, app: Running, words: string) => { await until(page, `“${words}” is saved`, () => saved(app, words)); return saved(app, words) as Line; };
const closed = (page: Page) => until(page, 'the box closed', async () => (await field(page).count()) === 0);
const opened = async (page: Page) => { await field(page).waitFor(); await until(page, 'it says what it is on', async () => (await label(page)).length > 0); };
type At = { x: number; y: number };
const wave = ({ x, y }: At, wide = 90): At[] => Array.from({ length: 14 }, (_, at) => ({ x: x - wide / 2 + (at * wide) / 13, y: y + Math.sin(at) * 14 }));
const drag = async (page: Page, points: At[], during?: () => Promise<unknown>) => { const [first, ...rest] = points; if (!first) return; await page.mouse.move(first.x, first.y); await page.mouse.down(); for (const [at, { x, y }] of rest.entries()) { await page.mouse.move(x, y); if (at === 6) await during?.(); } await page.mouse.up(); };
const optionDrag = async (page: Page, points: At[]) => { await page.keyboard.down('Alt'); await drag(page, points); await page.keyboard.up('Alt'); };
/** A finger or a pencil: the engine's own in Chromium, and events like its own elsewhere, where a driver has none. */
const stroke = async (page: Page, points: At[], type: 'touch' | 'pen' = 'touch') => {
	if (engine === 'chromium') {
		const tool = await page.context().newCDPSession(page); const [first, ...rest] = points; if (!first) return;
		if (type === 'touch') { await tool.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first] }); for (const one of rest) await tool.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [one] }); await tool.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
		else { const send = (how: 'mousePressed' | 'mouseMoved' | 'mouseReleased', { x, y }: At) => tool.send('Input.dispatchMouseEvent', { type: how, x, y, button: 'left', buttons: how === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' }); await send('mousePressed', first); for (const one of rest) await send('mouseMoved', one); await send('mouseReleased', rest.at(-1) ?? first); }
		return;
	}
	await page.evaluate(async ({ points, type }) => {
		const [first] = points; if (!first) return; const on = document.elementFromPoint(first.x, first.y); if (!on) return; const send = (what: string, { x, y }: { x: number; y: number }) => on.dispatchEvent(new PointerEvent(what, { bubbles: true, cancelable: true, composed: true, pointerId: 77, pointerType: type, isPrimary: true, button: what === 'pointermove' ? -1 : 0, buttons: what === 'pointerup' ? 0 : 1, clientX: x, clientY: y }));
		send('pointerdown', first); for (const one of points.slice(1)) { send('pointermove', one); await new Promise((done) => setTimeout(done, 8)); } send('pointerup', points.at(-1) ?? first);
	}, { points, type });
};

attempt('it is on at first: a click comments, and Enter adds it', async (page, app) => {
	check(await isOn(page), 'it is off'); const { x, y } = await middle(page, '#pay'); await page.mouse.click(x, y); await opened(page); check((await label(page)).join().includes('Check out'), (await label(page)).join());
	check(await field(page).evaluate((node) => node === document.activeElement), 'the field has no keyboard'); await field(page).fill('Bigger'); await page.keyboard.press('Enter'); await closed(page); check(!(await save(page, app, 'Bigger')).shape, 'it has a shape');
});
attempt('a drag makes a box', async (page, app) => {
	const { x, y } = await middle(page, 'h1'); await drag(page, [{ x: x - 60, y: y - 14 }, { x, y }, { x: x + 40, y: y + 24 }]); await opened(page); check((await label(page)).join().startsWith('Box on'), (await label(page)).join()); await field(page).fill('Boxed'); await page.keyboard.press('Enter'); const { shape } = await save(page, app, 'Boxed'); check(shape?.box && !shape.lines, JSON.stringify(shape));
});
attempt('Option held draws, another line joins it, and each can be taken back', async (page, app) => {
	const at = await middle(page, '#change'); await page.mouse.move(at.x, at.y); await page.keyboard.down('Alt'); await until(page, 'the pointer is a pencil', async () => (await glass(page).getAttribute('class'))?.includes('pencil')); check((await glass(page).evaluate((node) => getComputedStyle(node).cursor)).includes('svg'), 'no pencil');
	await drag(page, wave(at)); await opened(page); check((await label(page)).join().startsWith('Drawing on'), (await label(page)).join()); await drag(page, wave({ x: at.x, y: at.y + 60 })); await page.keyboard.up('Alt'); await until(page, 'two lines', async () => (await drawnNow(page)) === 2);
	check(await field(page).evaluate((node) => node === document.activeElement), 'the field lost the keyboard'); await page.keyboard.press('Control+z'); await until(page, 'one is taken back', async () => (await drawnNow(page)) === 1);
	await optionDrag(page, wave({ x: at.x, y: at.y + 60 })); await until(page, 'two again', async () => (await drawnNow(page)) === 2); await page.getByRole('button', { name: 'Undo the last line' }).click(); await until(page, 'one is taken back by its button', async () => (await drawnNow(page)) === 1);
	check(await field(page).evaluate((node) => node === document.activeElement), 'the button took the keyboard'); await page.keyboard.type('Rounder'); await page.keyboard.press('Enter'); await closed(page); const { shape } = await save(page, app, 'Rounder'); check(shape?.lines?.length === 1 && !shape.box, JSON.stringify(shape)?.slice(0, 200));
});
attempt('off, the prototype works by itself and Option still draws', async (page, app) => {
	await toggle(page).click(); check(!(await isOn(page)) && !(await glass(page).count()), 'it is still on'); const at = await middle(page, '#pay'); await inside(page).locator('#pay').evaluate((node) => node.addEventListener('click', () => { document.title = 'Pressed'; })); await page.mouse.click(at.x, at.y);
	await until(page, 'the press is the page’s', () => inside(page).locator('#pay').evaluate(() => document.title === 'Pressed')); check(!(await field(page).count()), 'a comment opened');
	await optionDrag(page, wave(at)); await opened(page); await until(page, 'the page is free again', async () => !(await glass(page).count())); await page.keyboard.type('Greener'); await page.keyboard.press('Enter'); await closed(page); check((await save(page, app, 'Greener')).shape?.lines, 'no lines'); check(!(await isOn(page)) && !(await glass(page).count()), 'it turned on');
});
attempt('Option held in the prototype’s own frame, and let go there', async (page) => {
	await toggle(page).click(); const at = await middle(page, '#pay'); await page.mouse.click(at.x, at.y); check(await frame(page).evaluate((node) => node === document.activeElement), 'the frame has no keyboard'); await page.keyboard.down('Alt'); await until(page, 'the pencil', async () => (await glass(page).getAttribute('class'))?.includes('pencil')); await page.keyboard.up('Alt'); await until(page, 'it is gone', async () => !(await glass(page).count()));
	await page.keyboard.press('c'); await until(page, 'C there turns it on', () => isOn(page)); await page.keyboard.press('Escape'); await until(page, 'Escape turns it off', async () => !(await isOn(page)));
});
attempt('let go before the line is done, it is done all the same', async (page) => {
	await toggle(page).click(); const at = await middle(page, 'h1'); await page.mouse.move(at.x, at.y); await page.keyboard.down('Alt'); await drag(page, wave(at), () => page.keyboard.up('Alt')); await opened(page); check((await label(page)).join().startsWith('Drawing on') && (await drawnNow(page)) === 1, (await label(page)).join()); check(!(await glass(page).count()), 'the glass stayed');
});
attempt('let go while the window is away, it does not stick', async (page) => {
	const at = await middle(page, 'h1'); await page.mouse.move(at.x, at.y); await page.keyboard.down('Alt'); await until(page, 'the pencil', async () => (await glass(page).getAttribute('class'))?.includes('pencil')); await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await until(page, 'no pencil', async () => !(await glass(page).getAttribute('class'))?.includes('pencil')); await page.keyboard.up('Alt');
	await drag(page, [{ x: at.x - 50, y: at.y - 12 }, at, { x: at.x + 50, y: at.y + 20 }]); await opened(page); check((await label(page)).join().startsWith('Box on'), (await label(page)).join());
});
attempt('Option while typing is left to the field', async (page) => {
	const at = await middle(page, '#pay'); await page.mouse.click(at.x, at.y); await opened(page); await page.evaluate(() => { addEventListener('keydown', (event) => { if (event.altKey) (window as never as { stopped: boolean }).stopped = event.defaultPrevented; }); });
	await page.keyboard.press('Alt+d'); check((await page.evaluate(() => (window as never as { stopped?: boolean }).stopped)) === false, 'the key was taken'); check(await field(page).evaluate((node) => node === document.activeElement), 'the field lost the keyboard'); await page.keyboard.type('cd'); check((await field(page).inputValue()).endsWith('cd') && (await isOn(page)), await field(page).inputValue());
});
attempt('C, Escape and D; V does nothing', async (page, app) => {
	await page.keyboard.press('v'); check(await isOn(page), 'V turned it off'); await page.keyboard.press('c'); check(!(await isOn(page)), 'C left it on'); await page.keyboard.press('c'); check(await isOn(page), 'C left it off'); await page.keyboard.press('Escape'); check(!(await isOn(page)), 'Escape left it on');
	await page.keyboard.press('d'); await until(page, 'D arms the pencil', async () => (await glass(page).getAttribute('class'))?.includes('pencil')); const at = await middle(page, '#change'); await drag(page, wave(at)); await opened(page); await drag(page, wave({ x: at.x, y: at.y + 50 })); await until(page, 'two lines', async () => (await drawnNow(page)) === 2);
	await page.keyboard.type('By D'); await page.keyboard.press('Enter'); await closed(page); check((await save(page, app, 'By D')).shape?.lines?.length === 2, 'not both lines'); check(!(await glass(page).count()) && !(await isOn(page)), 'D stayed on');
	await page.keyboard.press('d'); await glass(page).waitFor(); await page.keyboard.press('Escape'); await until(page, 'Escape drops D', async () => !(await glass(page).count()));
});
attempt('Escape: the comment first, then commenting', async (page, app) => {
	const at = await middle(page, '#pay'); await page.mouse.click(at.x, at.y); await opened(page); await field(page).fill('Never mind'); await page.keyboard.press('Escape'); await closed(page); check(await isOn(page), 'both went'); await page.keyboard.press('Escape'); check(!(await isOn(page)), 'it is still on'); check(!saved(app, 'Never mind'), 'it was saved');
});
attempt('a drawing alone: the arrow adds it, and a press beside it lets it go', async (page, app) => {
	const at = await middle(page, '#change'); await optionDrag(page, wave(at)); await opened(page); const add = page.getByRole('button', { name: 'Add comment (Enter)' }); check((await add.getAttribute('aria-disabled')) !== 'true', 'it can’t be added'); await add.click(); await closed(page); const { shape } = await save(page, app, ''); check(shape?.lines?.length === 1, 'no lines');
	await page.getByRole('button', { name: /^Comment \d.*A drawing/ }).waitFor(); const count = (kept(app, 'comments.json') as Line[]).length; await optionDrag(page, wave({ x: at.x, y: at.y + 90 })); await opened(page); const pay = await middle(page, '#pay'); await page.mouse.click(pay.x, pay.y); await closed(page); await page.waitForTimeout(500); check((kept(app, 'comments.json') as Line[]).length === count, 'it was added');
	await button(page, /^Send/).click(); await until(page, 'the agent has it', () => app.heard().length > 0, 80); const asked = app.heard()[0]?.asked ?? ''; check(asked.includes('"marked": "lines drawn on it"') && asked.includes('With nothing in `says`'), asked.slice(0, 900)); await until(page, 'the chat has it', async () => (await page.getByRole('region', { name: 'Chat with your agent' }).innerText()).includes('A drawing'));
	await until(page, 'it is answered', async () => ((kept(app, 'comments.json') as { words: string; answer?: object }[]).find((one) => !one.words)?.answer), 120);
});
attempt('drawn on a part and on a box, it keeps what it is on', async (page, app) => {
	const at = await middle(page, '#pay'); await page.mouse.click(at.x, at.y); await opened(page); await page.keyboard.type('Move it here'); await optionDrag(page, wave({ x: at.x - 100, y: at.y - 160 })); await until(page, 'a line', async () => (await drawnNow(page)) === 1); check((await label(page)).join() === 'Drawing on Button “Check out”', (await label(page)).join()); check((await page.locator('.marks .live').count()) === 1, 'its outline went'); await page.keyboard.press('Enter'); await closed(page);
	const one = await save(page, app, 'Move it here'); check(one.shape?.box?.width === 1 && one.shape.lines?.length === 1 && one.on[0]?.name.includes('Check out'), JSON.stringify(one).slice(0, 300));
	const head = await middle(page, 'h1'); await drag(page, [{ x: head.x - 60, y: head.y - 14 }, head, { x: head.x + 60, y: head.y + 24 }]); await opened(page); await optionDrag(page, wave({ x: head.x, y: head.y + 90 })); await until(page, 'a line on the box', async () => (await drawnNow(page)) === 2); await page.keyboard.press('Control+z'); await until(page, 'the box is as it was', async () => (await label(page)).join().startsWith('Box on')); await optionDrag(page, wave({ x: head.x, y: head.y + 90 })); await page.keyboard.type('Both'); await page.keyboard.press('Enter'); await closed(page); const both = await save(page, app, 'Both'); check(both.shape?.box && both.shape.lines?.length === 1, JSON.stringify(both.shape).slice(0, 200));
});
attempt('half written, it opens again with its words and lines', async (page, app) => {
	const at = await middle(page, '#change'); await optionDrag(page, wave(at)); await opened(page); await optionDrag(page, wave({ x: at.x, y: at.y + 60 })); await until(page, 'two lines', async () => (await drawnNow(page)) === 2); await page.keyboard.type('Half of'); await page.waitForTimeout(600); await page.reload(); await settled(page); await opened(page); await until(page, 'both lines', async () => (await drawnNow(page)) === 2); check((await field(page).inputValue()) === 'Half of', await field(page).inputValue());
	await page.keyboard.type(' it'); await page.keyboard.press('Enter'); await closed(page); check((await save(page, app, 'Half of it')).shape?.lines?.length === 2, 'the lines went');
	await optionDrag(page, wave(at)); await opened(page); await page.waitForTimeout(600); await page.reload(); await settled(page); await opened(page); await until(page, 'one with no words too', async () => (await drawnNow(page)) >= 3);
});
attempt('half written elsewhere, it can be deleted from the list, and brought back', async (page, app) => {
	const at = await middle(page, '#change'); await optionDrag(page, wave(at)); await opened(page); await page.keyboard.type('Not yet'); await page.waitForTimeout(600); const other = await page.context().newPage(); await other.goto(app.link); await other.bringToFront(); await settled(other); await other.getByRole('button', { name: /^All comments/ }).click(); const its = other.locator('#comments li', { hasText: 'Not added yet' }); await its.waitFor(); check((await its.innerText()).includes('Not yet'), await its.innerText());
	await its.getByRole('button', { name: 'Edit or delete' }).click(); await other.getByRole('menuitem', { name: 'Delete' }).click(); await until(other, 'it is gone', async () => !(await its.count())); await other.getByRole('button', { name: 'Undo' }).click(); await until(other, 'it is back', async () => (await other.locator('.marks .unsent').count()) === 1 || (await its.count()) === 1);
});
attempt('on version B and on its older step', async (page, app) => {
	await openB(page); await until(page, 'B', async () => ((await frame(page).getAttribute('title')) ?? '').includes('version B')); await page.waitForTimeout(500); const at = await middle(page, '#pay'); await optionDrag(page, wave(at)); await opened(page); await page.keyboard.type('On B'); await page.keyboard.press('Enter'); await closed(page); const one = await save(page, app, 'On B'); check(one.version === 'B' && one.step === 3 && one.shape?.lines, JSON.stringify(one).slice(0, 200));
	await button(page, /^History/).click(); await row(page, /^v2/).click(); await until(page, 'v2', async () => ((await frame(page).getAttribute('title')) ?? '').endsWith('v2')); await page.waitForTimeout(500); const there = await middle(page, '#pay'); await optionDrag(page, wave(there)); await opened(page); await page.keyboard.type('On v2'); await page.keyboard.press('Enter'); await closed(page); const old = await save(page, app, 'On v2'); check(old.version === 'B' && old.step === 2 && old.shape?.lines, JSON.stringify(old).slice(0, 200));
}, { kind: 'three' });
attempt('until the first version is ready it is off, and says why', async (page) => {
	await page.getByRole('textbox', { name: /^Message to/ }).fill('Make an order page, very slowly'); await page.keyboard.press('Enter'); await toggle(page).waitFor({ timeout: 15_000 }); check((await toggle(page).getAttribute('aria-disabled')) === 'true' && !(await isOn(page)), 'it is on'); await toggle(page).hover(); await page.getByText('You can comment once it’s ready').last().waitFor(); await page.keyboard.press('c'); check(!(await isOn(page)) && !(await glass(page).count()), 'C turned it on');
	await until(page, 'it is on once that’s ready', () => isOn(page), 200);
}, { kind: 'empty' });
attempt('the sizes are a menu, by mouse and by keyboard, as wide whichever is on', async (page) => {
	const its = button(page, /^Size: /); const wide = async () => Math.round((await its.boundingBox())?.width ?? 0); const each = [await wide()]; await its.click(); check((await page.getByRole('menuitemradio').allInnerTexts()).join('|') === 'Phone|Tablet|Desktop', (await page.getByRole('menuitemradio').allInnerTexts()).join('|')); await row(page, 'Tablet').click(); await until(page, 'a tablet', async () => ((await its.getAttribute('aria-label')) ?? '') === 'Size: Tablet'); each.push(await wide());
	await its.focus(); await page.keyboard.press('ArrowDown'); await page.getByRole('menuitemradio').first().waitFor(); await page.waitForTimeout(150); const was = await its.getAttribute('aria-label'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await until(page, 'another', async () => (await its.getAttribute('aria-label')) !== was); each.push(await wide()); check(new Set(each).size === 1, each.join());
	await its.click(); await page.keyboard.press('Escape'); await until(page, 'it closed', async () => !(await page.getByRole('menuitemradio').count())); check(await isOn(page), 'Escape turned commenting off too');
});
attempt('the words have the whole width, with no × by mouse', async (page) => {
	const at = await middle(page, '#change'); await optionDrag(page, wave(at)); await opened(page); const height = async () => Math.round((await field(page).boundingBox())?.height ?? 0); const one = await height(); await field(page).fill('Is this the correct stepper component?'); check((await height()) === one, `${await height()}, not ${one}`); check(!(await page.locator('.markup').getByRole('button', { name: /^Cancel/ }).count()), 'there is a ×');
	const seen: string[] = []; for (const words of ['Is this the correct stepper component? Yes', 'Is this the correct stepper component? Yes it is, and so is', 'one\ntwo\nthree\nfour\nfive\nsix\nseven']) { await field(page).fill(words); const inkEnd = await field(page).evaluate((node) => { const box = node.closest('.field'); const arrow = box?.querySelector('.save button')?.getBoundingClientRect(); const same = box?.querySelector('.same'); const range = document.createRange(); if (!same?.firstChild || !arrow) return 'none'; range.selectNodeContents(same.firstChild); const last = [...range.getClientRects()].at(-1); return last && last.right > arrow.left && last.bottom > arrow.top + 2 && last.top < arrow.bottom - 2 ? 'under the arrow' : 'clear'; }); seen.push(`${await height()} ${inkEnd}`); } check(!seen.join().includes('under'), seen.join()); console.log(`      heights: ${one}, ${seen.join(', ')}`);
	const save = page.getByRole('button', { name: 'Add comment (Enter)' }); const box = await save.boundingBox(); check(box && Math.round(box.width) === 24 && Math.round(box.height) === 24, JSON.stringify(box));
	await field(page).fill('Edit me'); await page.keyboard.press('Enter'); await closed(page); await page.getByRole('button', { name: /^Comment \d.*Edit me/ }).click(); await page.getByRole('button', { name: 'Edit me', exact: true }).click(); await field(page).waitFor(); check(!(await page.locator('.markup').getByRole('button', { name: /^Cancel/ }).count()), 'there is a × as it is edited'); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Edit me', exact: true }).waitFor();
});
attempt('a press beside it keeps the words, as before', async (page, app) => { const at = await middle(page, '#change'); await page.mouse.click(at.x, at.y); await opened(page); await field(page).fill('Kept'); const { x, y } = await middle(page, '#pay'); await page.mouse.click(x, y); await closed(page); await save(page, app, 'Kept'); });
attempt('a double click and a click with Option are one comment', async (page, app) => { const at = await middle(page, '#pay'); await page.mouse.dblclick(at.x, at.y); await opened(page); await page.waitForTimeout(500); check((await field(page).count()) === 1, 'it closed'); await page.keyboard.press('Escape'); await closed(page); await page.keyboard.down('Alt'); await page.mouse.dblclick(at.x, at.y); await page.keyboard.up('Alt'); await page.waitForTimeout(500); check((await field(page).count()) === 1, 'with Option it closed'); void app; });
attempt('a finger on a laptop’s screen draws, and its mouse still makes boxes', async (page) => { const at = await middle(page, 'h1'); await stroke(page, wave(at)); await opened(page); check((await label(page)).join().startsWith('Drawing on'), (await label(page)).join()); await page.keyboard.press('Escape'); await closed(page); await drag(page, [{ x: at.x - 50, y: at.y - 12 }, at, { x: at.x + 50, y: at.y + 20 }]); await opened(page); check((await label(page)).join().startsWith('Box on'), (await label(page)).join()); });
attempt('the app closed: a drawing is kept until it is back', async (page, app) => {
	await page.waitForTimeout(500); await app.stop(); await page.waitForTimeout(800); const at = await middle(page, '#change'); await optionDrag(page, wave(at)); await opened(page); await page.keyboard.type('While closed'); check((await page.getByRole('button', { name: 'Add comment (Enter)' }).getAttribute('aria-disabled')) === 'true', 'it can be added'); const { x, y } = await middle(page, '#pay'); await page.mouse.click(x, y); await closed(page); await page.locator('.marks .unsent').waitFor(); const back = await app.again(); await until(page, 'the app has it', () => (kept(back, 'unsent.json') as { words: string; about?: { shape?: { lines?: unknown[] } } }[] | undefined)?.some((one) => one.words === 'While closed' && one.about?.shape?.lines?.length === 1), 150); await back.stop();
}, { path: '/open/order' });

group = 'touch';
const onTouch = (name: string, does: Try['does'], sizes = ['tablet', 'phone']) => { for (const size of sizes) attempt(`${name}, on a ${size}`, does, { size, path: '/open/order' }); };
onTouch('a tap comments and a drag draws', async (page, app) => {
	const at = await middle(page, '#change'); await page.touchscreen.tap(at.x, at.y); await opened(page); check((await label(page)).join().includes('Change the pickup time') && !(await drawnNow(page)), (await label(page)).join()); await page.getByRole('button', { name: 'Cancel' }).tap(); await closed(page); check(await isOn(page), 'it turned off');
	const head = await middle(page, 'h1'); await stroke(page, wave(head)); await opened(page); check((await label(page)).join().startsWith('Drawing on'), (await label(page)).join()); check(!(await field(page).evaluate((node) => node === document.activeElement)), 'the keyboard came up'); await stroke(page, wave({ x: head.x + 60, y: head.y + 100 })); await until(page, 'two lines', async () => (await drawnNow(page)) === 2);
	await page.getByRole('button', { name: 'Undo the last line' }).tap(); await until(page, 'one line', async () => (await drawnNow(page)) === 1); await field(page).tap(); await field(page).fill('By finger'); await page.getByRole('button', { name: 'Add comment (Enter)' }).tap(); await closed(page); check((await save(page, app, 'By finger')).shape?.lines?.length === 1, 'no line');
	await stroke(page, wave(head)); await opened(page); await page.getByRole('button', { name: 'Add comment (Enter)' }).tap(); await closed(page); await save(page, app, '');
	for (const name of ['Cancel', 'Undo the last line', 'Add comment (Enter)']) void name;
});
onTouch('its buttons are big enough for a finger', async (page) => {
	const head = await middle(page, 'h1'); await stroke(page, wave(head)); await opened(page); const parts: string[] = []; for (const name of ['Cancel', 'Undo the last line', 'Add comment (Enter)']) { const its = page.getByRole('button', { name }); const hit = await its.evaluate((node) => { const { left, top, width, height } = node.getBoundingClientRect(); const [x, y] = [left + width / 2, top + height / 2]; const reach = (dx: number, dy: number) => { let far = 0; while (far < 40) { const at = document.elementFromPoint(x + dx * far, y + dy * far); if (!at || !(at === node || node.contains(at))) break; far += 1; } return far; }; return [Math.round(width), Math.round(height), reach(-1, 0) + reach(1, 0) - 1, reach(0, -1) + reach(0, 1) - 1]; }); parts.push(`${name}: ${hit.join(' ')}`); check((hit[2] ?? 0) >= 43 && (hit[3] ?? 0) >= 40, parts.join('; ')); } console.log(`      ${parts.join('; ')}`);
	const on = await toggle(page).boundingBox(); check(on && on.height >= 44 && on.width >= 44, JSON.stringify(on));
});
onTouch('a pencil draws at once, and a hand at rest beside it does nothing', async (page, app) => { const head = await middle(page, 'h1'); await stroke(page, wave(head), 'pen'); await opened(page); await stroke(page, wave({ x: head.x + 40, y: head.y + 90 }), 'pen'); await until(page, 'two lines', async () => (await drawnNow(page)) === 2); await field(page).fill('By pencil'); await page.getByRole('button', { name: 'Add comment (Enter)' }).tap(); await closed(page); check((await save(page, app, 'By pencil')).shape?.lines?.length === 2, 'not both'); }, ['tablet']);
onTouch('a mouse there makes a box', async (page) => { const head = await middle(page, 'h1'); await drag(page, [{ x: head.x - 50, y: head.y - 12 }, head, { x: head.x + 50, y: head.y + 20 }]); await opened(page); check((await label(page)).join().startsWith('Box on'), (await label(page)).join()); }, ['tablet']);
onTouch('off, a tap is the prototype’s', async (page) => { await toggle(page).tap(); await until(page, 'off', async () => !(await isOn(page))); await inside(page).locator('#pay').evaluate((node) => node.addEventListener('click', () => { document.title = 'Pressed'; })); await inside(page).locator('#pay').tap(); await until(page, 'the press is the page’s', () => inside(page).locator('#pay').evaluate(() => document.title === 'Pressed')); check(!(await field(page).count()), 'a comment opened'); });
if (engine === 'chromium') onTouch('two fingers scroll, with a comment open or not, and draw nothing', async (page) => {
	const at = await middle(page, 'h1'); const tool = await page.context().newCDPSession(page); const y = at.y + 260; const two = async () => { await tool.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y }] }); await tool.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y }, { x: at.x + 80, y }] }); for (let by = 10; by <= 120; by += 10) await tool.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: y - by }, { x: at.x + 80, y: y - by }] }); await tool.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
	await inside(page).locator('body').evaluate((node) => { node.style.minHeight = '3000px'; }); const far = () => inside(page).locator('body').evaluate(() => document.scrollingElement?.scrollTop ?? 0); await two(); await until(page, 'it scrolled', async () => (await far()) > 60); check(!(await field(page).count()) && !(await drawnNow(page)), 'it drew');
	await stroke(page, wave({ x: at.x, y: at.y + 200 })); await opened(page); const was = await far(); await two(); await until(page, 'it scrolled again', async () => (await far()) > was + 60); check((await field(page).count()) === 1 && (await drawnNow(page)) === 1, 'the comment went or was drawn on');
});

/** A made-up finger can't be captured, and the app needn't know. */
const quiet = () => { const own = Element.prototype.setPointerCapture; Element.prototype.setPointerCapture = function (id) { if (id !== 77) own.call(this, id); }; };
const only = process.env.GROUP; const like = process.env.LIKE && new RegExp(process.env.LIKE); let wrong = 0;
await all(tries.filter((one) => (!only || one.group === only) && (!like || like.test(one.name))).map(({ name, kind, path, size, does }) => async () => {
	const app = await run(kind); const page = await open(app, path, { ...widths[size] }); const problems: string[] = []; page.on('pageerror', (error) => problems.push(error.message)); await page.addInitScript(quiet); await page.evaluate(quiet);
	const from = Date.now(); try { await does(page, app); check(!problems.length, `errors: ${problems.join('; ')}`); console.log(`ok    ${name} (${((Date.now() - from) / 1000).toFixed(1)} s)`); }
	catch (error) { wrong++; console.log(`WRONG ${name}: ${(error as Error).message.split('\n').slice(0, 4).join(' ')}${problems.length ? ` · errors: ${problems.join('; ')}` : ''}`); await page.screenshot({ path: join(out, 'failed', `${engine}-${name.replace(/\W+/g, '-').slice(0, 70)}.png`) }).catch(() => undefined); }
	await page.context().close(); await app.stop();
}), 5);
console.log(wrong ? `${wrong} went wrong` : 'All as it should be'); process.exitCode = wrong ? 1 : 0; await quit();
