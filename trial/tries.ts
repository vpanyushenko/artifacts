// What closes a comment, what leaves it open, Undo that fails, and the notice, tried as someone would.
// The same tries run on the code before, to see what's as it was.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { all, button, fill, frame, inside, type Kind, kept, letter, middle, open, out, quit, row, type Running, run, settled, widths } from './app.ts';
import { cards } from './hands.ts';
import { fail, notice, words as saying } from './fail.ts';
import { around, byKeys, openByKeys } from './layers.ts';

mkdirSync(join(out, 'failed'), { recursive: true });
const engine = `${process.env.BROWSER || 'chromium'}${process.platform === 'darwin' ? '-mac' : ''}${process.env.CODE ? '-before' : ''}`;
const isBefore = Boolean(process.env.CODE);
type Does = (page: Page, app: Running, tell: (what: string) => void) => Promise<unknown>;
type More = { kind?: Kind; path?: string; size?: string; knows?: boolean; before?: (data: string) => void; only?: RegExp; after?: boolean };
const tries: ({ name: string; does: Does } & More)[] = [];
const attempt = (name: string, does: Does, more: More = {}) => tries.push({ name, does, ...more });

function check(is: unknown, what: string): asserts is { if (!is) throw new Error(what); }
async function until(page: Page, what: string, is: () => Promise<unknown> | unknown, most = 50) {
	for (let at = 0; at < most; at++) {
		if (await Promise.resolve().then(is).catch(() => false)) return;
		await page.waitForTimeout(80);
	}
	throw new Error(`Not so: ${what}`);
}
const field = (page: Page) => page.getByRole('textbox', { name: /^Your (comment|reply)$/ });
const chatBox = (page: Page) => page.getByRole('textbox', { name: /^Message to/ });
const glass = (page: Page) => page.locator('.glass');
const popover = (page: Page) => page.getByRole('dialog', { name: /^(New comment|Comment)$/ });
const divider = (page: Page) => page.getByRole('separator', { name: 'Resize the chat' });
const list = (page: Page) => page.locator('#comments');
const pin = (page: Page, name: string | RegExp) => page.locator('.ground').getByRole('button', { name }).first();
const half = (page: Page, words: string) => pin(page, `Go on writing: ${words}`);
const undoOf = (what: Page | Locator) => what.getByRole('button', { name: 'Undo', exact: true });
const lines = (page: Page) => page.locator('.marks > svg path').count();
const isOn = async (page: Page) => (await page.locator('[data-commenting]').first().getAttribute('aria-pressed')) === 'true';
const box = async (what: Locator) => { await what.waitFor(); const at = await what.boundingBox(); if (!at) throw new Error('It has no place'); return at; };
const has = (page: Page) => page.evaluate(() => { const one = document.activeElement; return `${one?.tagName} ${one?.getAttribute('aria-label') ?? one?.id ?? ''}`.slice(0, 60); });
/** Whether the prototype is drawn with the ring of the keyboard around it. */
const isRinged = (page: Page) => glass(page).evaluate((node) => node.matches(':focus-visible'));
type Kept = { id: string; words: string; deleted?: string; resolved?: string };
const saved = (app: Running, words: string) => ((kept(app, 'comments.json') ?? []) as Kept[]).find((one) => one.words === words && !one.deleted && !one.resolved);
const shot = async (page: Page, name: string) => { await page.waitForTimeout(300); await page.screenshot({ path: join(out, `${name}-${engine}.png`) }); };

async function begin(page: Page, part: string, words?: string) {
	const { x, y } = await middle(page, part);
	await page.mouse.move(x - 3, y);
	await page.mouse.click(x, y);
	await field(page).waitFor();
	await page.locator('.marks em').first().waitFor();
	if (words) await field(page).fill(words);
	return { x, y };
}
const closed = (page: Page, how: string) => until(page, how, async () => !(await field(page).count()));
const stays = async (page: Page, words: string, how: string) => { await page.waitForTimeout(500); check((await field(page).count()) && (await field(page).inputValue()) === words, how); };
async function draw(page: Page, points: [number, number][], during?: () => Promise<unknown>) {
	const [first, ...rest] = points;
	if (!first) return;
	await page.mouse.move(...first);
	await page.keyboard.down('Alt');
	await page.locator('.glass.pencil').waitFor();
	await page.mouse.down();
	for (const at of rest) { await page.mouse.move(...at); await page.waitForTimeout(8); }
	await during?.();
	await page.mouse.up();
	await page.keyboard.up('Alt');
}
const wave = (x: number, y: number): [number, number][] => Array.from({ length: 14 }, (_, n) => [x + n * 9, y + Math.sin(n) * 12]);
const composed = (what: Locator, _key = 'Escape') => what.evaluate((node) => { const event = new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, cancelable: true }); Object.defineProperty(event, 'keyCode', { value: 229 }); node.dispatchEvent(event); });
const scrollPage = (page: Page, by: number) => inside(page).locator('html').evaluate((_, by) => { scrollBy(0, by); }, by);

// --- What closes it.
attempt('Escape in the box drops the words', async (page) => {
	await begin(page, 'h1', 'No');
	await page.keyboard.press('Escape');
	await closed(page, 'closed');
	await page.waitForTimeout(300);
	check(!(await half(page, 'No').count()), 'it was kept');
	check(await isOn(page), 'commenting went off too');
});
attempt('Escape on the prototype drops them too, and leaves commenting on', async (page) => {
	await begin(page, 'h1', 'No again');
	await glass(page).evaluate((node) => (node as HTMLElement).focus());
	await page.keyboard.press('Escape');
	await closed(page, 'closed');
	await page.waitForTimeout(300);
	check(!(await half(page, 'No again').count()), 'it was kept');
	check(await isOn(page), 'commenting went off too');
});
attempt('Escape on a button of a note closes the note alone', async (page) => {
	await pin(page, /^Comment 1/).click();
	await popover(page).getByRole('button', { name: 'More actions' }).focus();
	await page.keyboard.press('Escape');
	await until(page, 'closed', async () => !(await popover(page).count()));
	check(await isOn(page), 'commenting went off too');
});
attempt('Escape as letters are composed closes nothing in the box', async (page) => {
	await begin(page, 'h1', 'にほん');
	await composed(field(page));
	await stays(page, 'にほん', 'it closed');
});
attempt('Escape as letters are composed in the chat loses no words', async (page, _, tell) => {
	await begin(page, 'h1', 'にほん');
	await chatBox(page).focus();
	await composed(chatBox(page));
	await page.waitForTimeout(400);
	const isOpen = (await field(page).count()) > 0;
	tell(isOpen ? 'the box stays' : 'the box is put away');
	check(isOpen, 'it is put away');
});
attempt('a press in the chat’s field keeps the words, and the field has the keyboard', async (page) => {
	await begin(page, 'h1', 'Half');
	await chatBox(page).click();
	await closed(page, 'closed');
	await half(page, 'Half').waitFor();
	check((await has(page)).includes('Message to'), `the keyboard is on ${await has(page)}`);
	await half(page, 'Half').click();
	await field(page).waitFor();
	check((await field(page).inputValue()) === 'Half', 'going on has no words');
});
attempt('a press on nothing in the chat keeps them, with no ring around the prototype', async (page, _, tell) => {
	await begin(page, 'h1', 'Half');
	const at = await box(page.getByRole('region', { name: 'Conversation' }));
	await page.mouse.click(at.x + 6, at.y + at.height - 6);
	await closed(page, 'closed');
	await half(page, 'Half').waitFor();
	await page.waitForTimeout(300);
	tell(`the keyboard is on ${await has(page)}`);
	await shot(page, 'pressed-on-nothing');
	check(!(await isRinged(page)), 'the prototype has the ring of the keyboard');
});
attempt('a press on another control closes it, and that does its own at once', async (page, _, tell) => {
	await begin(page, 'h1', 'Half');
	await button(page, /^Size: /).click();
	await page.getByRole('menuitemradio').first().waitFor();
	await closed(page, 'closed');
	await half(page, 'Half').waitFor();
	check(!(await isRinged(page)), 'the prototype has the ring of the keyboard');
	await page.keyboard.press('Escape');
	await until(page, 'the menu closed', async () => !(await page.getByRole('menuitemradio').count()));
	await page.waitForTimeout(200);
	tell(`after the menu the keyboard is on ${await has(page)}`);
	check((await has(page)).includes('Size'), `the keyboard is on ${await has(page)}`);
});
for (const where of ['the prototype', 'the chat']) attempt(`a right-click on ${where} keeps the words`, async (page) => {
	const { x, y } = await begin(page, 'h1', 'Later');
	const chat = await box(page.getByRole('region', { name: 'Conversation' }));
	if (where === 'the chat') await page.mouse.click(chat.x + 20, chat.y + chat.height - 10, { button: 'right' });
	else await page.mouse.click(x + 200, y + 300, { button: 'right' });
	await closed(page, 'closed');
	await half(page, 'Later').waitFor();
});
attempt('a press on the prototype keeps them, and begins nothing', async (page) => {
	await begin(page, 'h1', 'Later');
	const at = await middle(page, 'li:nth-child(5) h2');
	await page.mouse.click(at.x + 200, at.y);
	await closed(page, 'closed');
	await page.waitForTimeout(600);
	check(!(await field(page).count()), 'it began another');
	await half(page, 'Later').waitFor();
});
attempt('with commenting off, a press in the prototype puts a note away', async (page) => {
	await page.locator('[data-commenting]').first().click();
	await pin(page, /^Comment 1/).click();
	await popover(page).waitFor();
	const at = await middle(page, 'li:nth-child(5) h2');
	await page.mouse.click(at.x + 150, at.y);
	await until(page, 'closed', async () => !(await popover(page).count()));
});
attempt('its part scrolled away, it is put away with its words', async (page) => {
	await begin(page, 'li:nth-child(2) h2', 'Name it better');
	await scrollPage(page, 40);
	await stays(page, 'Name it better', 'a small scroll closed it');
	await scrollPage(page, 900);
	await closed(page, 'closed once out of sight');
	await scrollPage(page, -2000);
	await half(page, 'Name it better').click();
	await field(page).waitFor();
	check((await field(page).inputValue()) === 'Name it better', 'the words are gone');
});

// --- What leaves it open.
attempt('the divider, by mouse and by keys, leaves it open', async (page) => {
	await begin(page, 'h1', 'Bigger, please');
	const at = await box(divider(page));
	const y = at.y + at.height / 2;
	await page.mouse.move(at.x, y);
	await page.mouse.down();
	for (let n = 1; n <= 10; n++) await page.mouse.move(at.x - 12 * n, y);
	check((await field(page).inputValue()) === 'Bigger, please', 'gone while dragged');
	await page.mouse.up();
	await stays(page, 'Bigger, please', 'gone after');
	check(Math.abs((await box(divider(page))).x - at.x + 120) < 4, 'the divider did not move');
	const [its, part] = [await box(popover(page)), (await middle(page, 'h1')).box];
	check(its.y > part.y && its.y - part.y - part.height < 60, `it is not by its part: ${JSON.stringify([its, part])}`);
	await divider(page).focus();
	for (let n = 0; n < 6; n++) await page.keyboard.press('ArrowRight');
	await stays(page, 'Bigger, please', 'gone after the keys');
});
attempt('one more line is drawn with it open, and the label takes a line back', async (page) => {
	const at = await middle(page, 'li:nth-child(2)');
	await draw(page, wave(at.x - 80, at.y));
	await field(page).waitFor();
	await field(page).fill('Here');
	await draw(page, wave(at.x - 80, at.y + 260));
	await until(page, 'two lines', async () => (await lines(page)) === 2);
	await stays(page, 'Here', 'it closed');
	await button(page, 'Undo the last line').click();
	await until(page, 'one line', async () => (await lines(page)) === 1);
	await stays(page, 'Here', 'taking a line back closed it');
});
for (const where of ['over the chat', 'over the box itself', 'past the window']) attempt(`a line let go ${where} joins it`, async (page, _, tell) => {
	const at = await middle(page, 'li:nth-child(2)');
	await draw(page, wave(at.x - 80, at.y));
	await field(page).waitFor();
	await field(page).fill('Here');
	await page.waitForTimeout(300);
	const [its, chat] = [await box(popover(page)), await box(chatBox(page))];
	const end: [number, number] = where === 'over the chat' ? [chat.x + 60, chat.y - 200] : where === 'past the window' ? [at.x, -30] : [its.x + its.width / 2, its.y + its.height / 2];
	await page.evaluate(() => addEventListener('mouseup', ({ target }) => { document.body.dataset.up = (target as Element).className?.toString().slice(0, 30) || (target as Element).nodeName; }, true));
	await draw(page, [...wave(at.x - 80, at.y + 260), end]);
	tell(`the button came up on: ${await page.evaluate(() => document.body.dataset.up)}`);
	await until(page, 'two lines', async () => (await lines(page)) === 2);
	await stays(page, 'Here', 'it closed');
});
for (const where of ['the field', 'the prototype', 'a button of the box']) attempt(`Escape in the middle of one more line, the keyboard in ${where}`, async (page, _, tell) => {
	const at = await middle(page, 'li:nth-child(2)');
	await draw(page, wave(at.x - 80, at.y));
	await field(page).waitFor();
	await field(page).fill('Here');
	if (where === 'the prototype') await glass(page).evaluate((node) => (node as HTMLElement).focus());
	if (where === 'a button of the box') await popover(page).getByRole('button', { name: /^Add comment/ }).evaluate((node) => (node as HTMLElement).focus());
	const was = await has(page);
	let during = -1;
	await draw(page, wave(at.x - 80, at.y + 260), async () => {
		await page.keyboard.press('Escape');
		await page.waitForTimeout(150);
		during = await lines(page);
	});
	await stays(page, 'Here', 'it closed with the line');
	check((await lines(page)) === 1, `it has ${await lines(page)} lines`);
	check(during === 1, `with the button still down it shows ${during} lines`);
	tell(`the line alone is taken back, at once, with the keyboard on ${was}`);
	await draw(page, wave(at.x - 80, at.y + 260));
	await until(page, 'the next line joins', async () => (await lines(page)) === 2);
	await field(page).focus();
	await page.keyboard.press('Escape');
	await closed(page, 'Escape drops it once no line is being drawn');
});
attempt('Escape as letters are composed, in the middle of one more line, leaves both be', async (page) => {
	const at = await middle(page, 'li:nth-child(2)');
	await draw(page, wave(at.x - 80, at.y));
	await field(page).waitFor();
	await field(page).fill('Here');
	await draw(page, wave(at.x - 80, at.y + 260), () => composed(field(page)));
	await until(page, 'two lines', async () => (await lines(page)) === 2);
	await stays(page, 'Here', 'it closed');
});
attempt('a second box', async (page, _, tell) => {
	await begin(page, 'h1', 'The first');
	const at = await middle(page, 'li:nth-child(4)');
	await page.mouse.move(at.x - 100, at.y - 20);
	await page.mouse.down();
	for (let n = 1; n <= 8; n++) await page.mouse.move(at.x - 100 + n * 20, at.y - 20 + n * 8);
	await page.mouse.up();
	await page.waitForTimeout(700);
	const isOpen = (await field(page).count()) > 0;
	tell(isOpen ? `a box is open: ${await field(page).inputValue()}` : `none is open, ${(await half(page, 'The first').count()) ? 'the first is half written' : 'the first is gone'}`);
	check(!isOpen && (await half(page, 'The first').count()), 'not as it was');
});
attempt('a double click opens one, and it stays', async (page) => {
	const { x, y } = await middle(page, 'h1');
	await page.mouse.dblclick(x, y);
	await field(page).waitFor();
	await stays(page, '', 'the second click closed it');
});
for (const how of ['mouse', 'keys with commenting off']) attempt(`the way back from zooming leaves it open, by ${how}`, async (page, _, tell) => {
	const { x, y } = await middle(page, '#change');
	if (how === 'mouse') await begin(page, '#change', 'Closer');
	else {
		await page.locator('[data-commenting]').first().click();
		await draw(page, wave(x - 100, y));
		await field(page).waitFor();
		await field(page).fill('Closer');
	}
	await page.mouse.move(x - 200, y + 300);
	await page.keyboard.down('Control');
	for (let n = 0; n < 6; n++) { await page.mouse.wheel(0, -30); await page.waitForTimeout(30); }
	await page.keyboard.up('Control');
	await stays(page, 'Closer', 'zooming closed it');
	const back = button(page, /^Zoomed to/);
	if (how === 'mouse') await back.click();
	else { await back.focus(); await page.keyboard.press('Enter'); }
	await until(page, 'it is whole again', async () => !(await page.getByRole('button', { name: /^Zoomed to/ }).count()));
	await stays(page, 'Closer', 'the way back closed it');
	tell(`the keyboard is on ${await has(page)}`);
});
attempt('History opens over it and back, and it is as it was left', async (page) => {
	await begin(page, 'h1', 'Under it');
	await page.locator('[data-history]').first().click();
	await cards(page).waitFor();
	await page.waitForTimeout(700);
	const at = await box(cards(page));
	await page.mouse.click(at.x + 8, at.y + at.height - 8);
	await page.waitForTimeout(500);
	if (await cards(page).count()) await page.locator('[data-history]').first().click();
	await until(page, 'History closed', async () => !(await cards(page).count()), 80);
	await stays(page, 'Under it', 'it closed');
});
attempt('a press beside the note’s own menu closes the menu, and the note stays', async (page) => {
	await pin(page, /^Comment 1/).click();
	await popover(page).getByRole('button', { name: 'More actions' }).click();
	const item = page.getByRole('menuitem').first();
	await item.waitFor();
	await popover(page).getByText('You', { exact: true }).first().click();
	await until(page, 'the menu closed', async () => !(await item.count()));
	check(await popover(page).count(), 'the note closed too');
});
for (const what of ['History', 'the way back from zooming']) attempt(`the note’s own menu closes for a press on ${what}`, async (page, _, tell) => {
	if (what !== 'History') {
		const at = await middle(page, '#pay'); await page.mouse.move(at.x, at.y);
		await page.keyboard.down('Control');
		for (let n = 0; n < 6; n++) { await page.mouse.wheel(0, -30); await page.waitForTimeout(30); }
		await page.keyboard.up('Control');
		await button(page, /^Zoomed to/).waitFor();
	}
	await pin(page, /^Comment 1/).evaluate((node) => (node as HTMLElement).click());
	await popover(page).getByRole('button', { name: 'More actions' }).click();
	const items = page.getByRole('menuitem');
	await items.first().waitFor();
	if (what === 'History') await page.locator('[data-history]').first().click();
	else await button(page, /^Zoomed to/).click();
	await page.waitForTimeout(700);
	await shot(page, `own-menu-${what === 'History' ? 'history' : 'zoom'}`);
	tell((await items.count()) ? 'it stays open' : 'it closed');
	check(!(await items.count()), 'the menu stays open');
});
attempt('its own buttons leave the box to Markup: a reply, back, and an edit', async (page) => {
	await pin(page, /^Comment 1/).click();
	await popover(page).getByRole('button', { name: 'Reply', exact: true }).click();
	await field(page).fill('More of it');
	await stays(page, 'More of it', 'the reply closed');
	await page.keyboard.press('Escape');
	await popover(page).getByRole('button', { name: 'Reply', exact: true }).waitFor();
});
attempt('another number opens that one, and its own keeps it', async (page) => {
	await begin(page, 'h1', 'Mine');
	await pin(page, /^Comment 1/).click();
	await until(page, 'the note', async () => (await popover(page).count()) === 1 && !(await field(page).count()));
	await half(page, 'Mine').waitFor();
	await pin(page, /^Comment 1/).click();
	await page.waitForTimeout(500);
	check((await popover(page).count()) === 1, 'its own number closed it');
});
for (const what of ['the way back from zooming', 'History']) attempt(`a menu over it closes for a press on ${what}`, async (page, _, tell) => {
	const at = await middle(page, '#change');
	if (what === 'the way back from zooming') {
		await page.mouse.move(at.x - 200, at.y + 300);
		await page.keyboard.down('Control');
		for (let n = 0; n < 6; n++) { await page.mouse.wheel(0, -30); await page.waitForTimeout(30); }
		await page.keyboard.up('Control');
		await button(page, /^Zoomed to/).waitFor();
	}
	const items = page.getByRole('menuitemradio');
	await button(page, /^Size: /).click();
	await items.first().waitFor();
	if (what === 'History') await page.locator('[data-history]').first().click();

	else await button(page, /^Zoomed to/).click();
	await page.waitForTimeout(700);
	tell((await items.count()) ? 'it stays open' : 'it closed');
	await until(page, 'the menu closed', async () => !(await items.count()));
});

const overs = { Size: { name: /^Size: /, inside: 'menuitemradio' }, versions: { name: /^Version: /, inside: 'menuitemradio' }, 'the phone’s code': { name: /^Open on a phone/, inside: 'dialog' } } as const;
type Over = keyof typeof overs;
type By = (page: Page, at: { x: number; y: number }) => Promise<unknown>;
const presses: Record<string, { by: By; size?: string; only?: RegExp }> = {
	'a click': { by: (page, { x, y }) => page.mouse.click(x, y) },
	'a dragged box': { by: async (page, { x, y }) => { await page.mouse.move(x, y); await page.mouse.down(); for (let n = 1; n <= 8; n++) await page.mouse.move(x + n * 15, y + n * 8); await page.mouse.up(); } },
	'a drawn line': { by: (page, { x, y }) => draw(page, wave(x, y)) },
	'a pencil': { only: /^chromium/, by: async (page, { x, y }) => { const pen = await page.context().newCDPSession(page); const put = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', by: number) => pen.send('Input.dispatchMouseEvent', { type, x: x + by, y: y + by / 3, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' }); await put('mousePressed', 0); for (let n = 1; n <= 8; n++) await put('mouseMoved', n * 12); await put('mouseReleased', 96); } },
	'a finger': { size: 'tablet', by: (page, { x, y }) => page.touchscreen.tap(x, y) },
	'a finger’s line': { size: 'tablet', only: /^chromium/, by: async (page, { x, y }) => { const cdp = await page.context().newCDPSession(page); const put = (type: 'touchStart' | 'touchMove' | 'touchEnd', by = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + by, y: y + by / 3 }] }); await put('touchStart'); for (let n = 1; n <= 8; n++) await put('touchMove', n * 12); await put('touchEnd'); } },
};
const cases: [Over, string][] = [...Object.keys(presses).map((how): [Over, string] => ['Size', how]), ['versions', 'a click'], ['the phone’s code', 'a click']];
for (const [over, how] of cases) {
	const { by, size, only } = presses[how] ?? {};
	if (by) attempt(`with ${over} open, ${how} on the prototype puts it away and begins nothing`, async (page, app) => {
		const { name, inside: role } = overs[over];
		const opens = button(page, name);
		if (size) await opens.tap(); else await opens.click();
		const items = role === 'dialog' ? page.getByRole(role, { name: 'Open on a phone' }) : page.getByRole(role);
		await items.first().waitFor();
		await page.waitForTimeout(300);
		const part = await middle(page, 'li:nth-child(6) h2');
		const at = { x: part.x + 60, y: part.y };
		if (how === 'a click') { await page.mouse.move(at.x, at.y); await page.mouse.down(); await until(page, 'it closes as the press goes down', async () => !(await items.count())); await page.mouse.up(); } else await by(page, at);
		await until(page, 'it closed', async () => !(await items.count()));
		await page.waitForTimeout(700);
		check(!(await field(page).count()), 'a comment was begun');
		check(!(await lines(page)), 'a line was drawn');
		await shot(page, `menu-put-away-${over.replace(/\W+/g, '-')}-${how.replace(/\W+/g, '-')}`);
		await by(page, at);
		await field(page).waitFor();
		check(!(await items.count()), 'the menu is open again');
		void app;
	}, { ...(size && { size }), ...(only && { only }), ...(over === 'versions' && { kind: 'nine' as const }) });
}
// --- A menu over what's open: the press is for the menu alone.
/** A place on the prototype with nothing over it, and room beside it for a line. */
const bare = (page: Page) => glass(page).evaluate((node) => {
	const { left, top, right, bottom } = node.getBoundingClientRect();
	const is = (x: number, y: number) => document.elementFromPoint(x, y) === node;
	for (let y = bottom - 90; y > top + 40; y -= 20) for (let x = left + 40; x < right - 180; x += 20) if ([0, 45, 90, 130].every((by) => is(x + by, y - 14) && is(x + by, y + 14) && is(x + by, y + 44))) return { x, y };
	throw new Error('Nowhere on the prototype is bare');
});
const byRight: By = (page, { x, y }) => page.mouse.click(x, y, { button: 'right' });
const byOf = (how: string): By => { const by = how === 'a right-click' ? byRight : presses[how]?.by; if (!by) throw new Error(how); return by; };
for (const how of ['a click', 'a right-click', 'a finger']) attempt(`a menu over a note: ${how} on the prototype closes the menu alone, the next one the note`, async (page) => {
	await pin(page, /^Comment 1/).click();
	await popover(page).getByRole('button', { name: 'More actions' }).click();
	const items = page.getByRole('menuitem');
	await items.first().waitFor();
	await page.waitForTimeout(300);
	const at = await bare(page);
	await byOf(how)(page, at);
	await until(page, 'the menu closed', async () => !(await items.count()));
	await page.waitForTimeout(500);
	check(await popover(page).count(), 'the note closed with the menu');
	await shot(page, `menu-over-note-${how.replace(/\W+/g, '-')}`);
	await byOf(how)(page, at);
	await until(page, 'the note closed', async () => !(await popover(page).count()));
	check(!(await field(page).count()), 'a comment was begun');
}, how === 'a finger' ? { size: 'tablet' } : {});
for (const how of ['a click', 'a right-click']) attempt(`a menu over the list: ${how} on the prototype closes the menu alone, the next one the list`, async (page) => {
	await button(page, /^All comments/).click();
	await list(page).waitFor();
	const more = list(page).getByRole('button', { name: 'More actions' }).first();
	await more.hover({ force: true });
	await more.click();
	const items = page.getByRole('menuitem');
	await items.first().waitFor();
	await page.waitForTimeout(300);
	const at = await bare(page);
	await byOf(how)(page, at);
	await until(page, 'the menu closed', async () => !(await items.count()));
	await page.waitForTimeout(500);
	check(await list(page).count(), 'the list closed with the menu');
	await shot(page, `menu-over-list-${how.replace(/\W+/g, '-')}`);
	await byOf(how)(page, at);
	await until(page, 'the list closed', async () => !(await list(page).count()));
	check(!(await field(page).count()), 'a comment was begun');
}, { kind: 'three', path: '/open/order' });
for (const how of ['a click', 'a drawn line', 'a right-click', 'a pencil', 'a finger’s line']) attempt(`a menu over a half-written comment: ${how} on the prototype closes the menu alone, the next one does its own`, async (page) => {
	const isTablet = how === 'a finger’s line';
	if (isTablet) { const { x, y } = await middle(page, 'h1'); await page.touchscreen.tap(x, y); await field(page).waitFor(); await field(page).fill('Here'); } else await begin(page, 'h1', 'Here');
	await button(page, /^Size: /).evaluate((node) => (node as HTMLElement).focus());
	await page.keyboard.press('Enter');
	const items = page.getByRole('menuitemradio');
	await items.first().waitFor();
	await page.waitForTimeout(300);
	check(await field(page).count(), 'the comment closed as the menu opened');
	const was = await lines(page);
	const at = await bare(page);
	await byOf(how)(page, at);
	await until(page, 'the menu closed', async () => !(await items.count()));
	await stays(page, 'Here', 'the comment closed with the menu');
	check((await lines(page)) === was, 'a line was drawn');
	await shot(page, `menu-over-words-${how.replace(/\W+/g, '-')}`);
	await byOf(how)(page, at);
	if (how === 'a click' || how === 'a right-click') { await closed(page, 'the next one puts it away'); await half(page, 'Here').waitFor(); return; }
	await until(page, 'the next line joins', async () => (await lines(page)) === was + 1);
	await stays(page, 'Here', 'the next line closed it');
}, { ...(how === 'a finger’s line' && { size: 'tablet' }), ...(/pencil|finger/.test(how) && { only: /^chromium/ }) });

// --- A press that ends elsewhere than it began: where it began says what it does.
type At = { x: number; y: number };
/** Holds the mouse down on one place, and lets it go on another. */
async function slide(page: Page, from: At, to: At, during?: () => Promise<unknown>) {
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	for (let n = 1; n <= 8; n++) await page.mouse.move(from.x + ((to.x - from.x) * n) / 8, from.y + ((to.y - from.y) * n) / 8);
	await during?.();
	await page.mouse.up();
}
const center = async (what: Locator): Promise<At> => { const { x, y, width, height } = await box(what); return { x: x + width / 2, y: y + height / 2 }; };
/** The gray beside a phone's screen, with nothing over it. */
const gray = (page: Page) => page.locator('.stage').evaluate((node) => {
	const { left, top, right, bottom } = node.getBoundingClientRect();
	for (let y = bottom - 60; y > top + 60; y -= 10) for (const x of [left + 10, right - 10]) {
		const on = document.elementFromPoint(x, y);
		if (on && node.contains(on) && !on.closest('.glass, [data-tg-popover-surface], button')) return { x, y };
	}
	throw new Error('Nowhere is gray');
});
const overChat = async (page: Page): Promise<At> => { const { x, y } = await box(chatBox(page)); return { x: x + 60, y: y - 200 }; };
const ends: Record<string, (page: Page) => Promise<At>> = {
	'the gray beside a phone’s screen': gray,
	'another number': (page) => center(pin(page, /^Comment 1/)),
	'the chat': overChat,
	'the toolbar': async (page) => { const { x, y } = await center(page.locator('[data-history]').first()); return { x: x - 60, y }; },
};
/** Notes what the button comes up on. */
const hear = (page: Page) => page.evaluate(() => addEventListener('mouseup', ({ target }) => { document.body.dataset.up = (target as Element).className?.toString().slice(0, 30) || (target as Element).nodeName; }, true));
const heardOn = (page: Page) => page.evaluate(() => document.body.dataset.up);
const asPhone = async (page: Page) => { await button(page, /^Size: /).click(); await page.getByRole('menuitemradio', { name: /^Phone/ }).click(); await until(page, 'the menu closed', async () => !(await page.getByRole('menuitemradio').count())); await page.waitForTimeout(700); };
const openSizeByKeys = async (page: Page) => {
	await button(page, /^Size: /).evaluate((node) => (node as HTMLElement).focus());
	await page.keyboard.press('Enter');
	const items = page.getByRole('menuitemradio');
	await items.first().waitFor();
	await page.waitForTimeout(300);
	check(await field(page).count(), 'the comment closed as the menu opened');
	return items;
};
for (const [where, find] of Object.entries(ends)) {
	for (const isDropped of [false, true]) attempt(`slid off: one more line let go over ${where}${isDropped ? ', after Escape' : ''}`, async (page, _, tell) => {
		if (find === gray) await asPhone(page);
		await begin(page, 'h1');
		await page.waitForTimeout(400);
		const from = await bare(page);
		const to = await find(page);
		await hear(page);
		await page.mouse.move(from.x, from.y);
		await page.keyboard.down('Alt');
		await page.locator('.glass.pencil').waitFor();
		await slide(page, from, to, async () => { if (isDropped) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } });
		await page.keyboard.up('Alt');
		tell(`the button came up on: ${await heardOn(page)}`);
		if (!isDropped) await until(page, 'the line joins', async () => (await lines(page)) === 1);
		await stays(page, '', 'it closed');
		check((await lines(page)) === (isDropped ? 0 : 1), `it has ${await lines(page)} lines`);
	});
	attempt(`slid off: a menu over a half-written comment, the press let go over ${where}`, async (page, _, tell) => {
		if (find === gray) await asPhone(page);
		await begin(page, 'h1', 'Here');
		const items = await openSizeByKeys(page);
		const from = await bare(page);
		await page.keyboard.press('Escape');
		await until(page, 'Escape closes the menu alone', async () => !(await items.count()));
		const to = await find(page);
		await openSizeByKeys(page);
		await hear(page);
		await slide(page, from, to);
		tell(`the button came up on: ${await heardOn(page)}`);
		await until(page, 'the menu closed', async () => !(await items.count()));
		await stays(page, 'Here', 'the comment closed with the menu');
		check(!(await lines(page)), 'a line was drawn');
		await page.mouse.click(from.x, from.y);
		await closed(page, 'the next press puts it away');
		await half(page, 'Here').waitFor();
	});
}
for (const what of ['History', 'the way back from zooming', 'the label’s undo']) attempt(`slid off: a press on ${what} let go over the chat does nothing`, async (page, _, tell) => {
	const isLine = what === 'the label’s undo';
	if (isLine) { const at = await middle(page, 'li:nth-child(2)'); await draw(page, wave(at.x - 80, at.y)); await field(page).waitFor(); await field(page).fill('Here'); } else await begin(page, '#change', 'Here');
	if (what === 'the way back from zooming') {
		const at = await middle(page, '#change');
		await page.mouse.move(at.x - 200, at.y + 300);
		await page.keyboard.down('Control');
		for (let n = 0; n < 6; n++) { await page.mouse.wheel(0, -30); await page.waitForTimeout(30); }
		await page.keyboard.up('Control');
	}
	const on = what === 'History' ? page.locator('[data-history]').first() : button(page, isLine ? 'Undo the last line' : /^Zoomed to/);
	await on.waitFor();
	await page.waitForTimeout(400);
	await hear(page);
	await slide(page, await center(on), await overChat(page));
	tell(`the button came up on: ${await heardOn(page)}`);
	await stays(page, 'Here', 'it closed');
	check((await on.count()) && !(await cards(page).count()) && (!isLine || (await lines(page)) === 1), 'it did what it does');
	await chatBox(page).click();
	await closed(page, 'a press on the chat still puts it away');
	await page.getByText('Not added yet').last().waitFor();
});
attempt('slid off: a press on the chat let go over the prototype', async (page, _, tell) => {
	await begin(page, 'h1', 'Here');
	await slide(page, await overChat(page), await bare(page));
	await page.waitForTimeout(500);
	const isOpen = (await field(page).count()) > 0;
	tell(isOpen ? 'it stays' : 'it is put away');
	if (isOpen) await chatBox(page).click();
	await closed(page, 'closed');
	await half(page, 'Here').waitFor();
});
attempt('a menu over a half-written comment closes for the label’s undo, and the comment stays', async (page) => {
	const at = await middle(page, 'li:nth-child(2)');
	await draw(page, wave(at.x - 80, at.y));
	await field(page).waitFor();
	await field(page).fill('Here');
	const items = await openSizeByKeys(page);
	await button(page, 'Undo the last line').click();
	await until(page, 'the menu closed', async () => !(await items.count()));
	await until(page, 'the line is taken back', async () => !(await lines(page)));
	await stays(page, 'Here', 'the comment closed with the menu');
});

// --- What's opened by the keyboard over a half-written comment goes first, alone.
for (const [what, over] of Object.entries(byKeys)) {
	const { shows, kind } = over;
	const slug = what.replace(/\W+/g, '-');
	attempt(`by keyboard over words, ${what}: Escape closes it alone, the next one the comment`, async (page, _, tell) => {
		await begin(page, 'h1', 'Here');
		await openByKeys(page, over);
		await shot(page, `keys-${slug}`);
		await page.keyboard.press('Escape');
		await until(page, `${what} closed`, async () => !(await shows(page).count()));
		await stays(page, 'Here', 'the comment closed with it');
		tell(`the keyboard is on ${await has(page)}`);
		await page.keyboard.press('Escape');
		await closed(page, 'the next Escape closes the comment');
		await page.waitForTimeout(300);
		tell((await half(page, 'Here').count()) ? 'the next Escape keeps the words' : 'the next Escape drops them');
	}, { ...(kind && { kind }) });
	if (what === 'History') continue;
	attempt(`by keyboard over words, ${what}: a press on the chat closes it alone, the next one the comment`, async (page) => {
		await begin(page, 'h1', 'Here');
		await openByKeys(page, over);
		const at = await box(page.getByRole('region', { name: 'Conversation' }));
		const [x, y] = [at.x + 5, at.y + at.height * 0.7];
		await page.mouse.click(x, y);
		await until(page, `${what} closed`, async () => !(await shows(page).count()));
		await stays(page, 'Here', 'the comment closed with it');
		await page.mouse.click(x, y);
		await closed(page, 'the next press closes the comment');
		await page.getByText('Not added yet').last().waitFor();
	}, { ...(kind && { kind }) });
	attempt(`by keyboard over words, ${what}: a press in the comment’s field closes it alone`, async (page) => {
		await begin(page, 'h1', 'Here');
		await openByKeys(page, over);
		// A place of it that nothing covers, as a long menu does the most of it.
		const at = await field(page).evaluate((node) => { const { right, left, top, height } = node.getBoundingClientRect(); for (let x = right - 4; x > left; x -= 4) if (document.elementFromPoint(x, top + height / 2) === node) return { x, y: top + height / 2 }; throw new Error("All of it is covered"); });
		await page.mouse.click(at.x, at.y);
		await until(page, `${what} closed`, async () => !(await shows(page).count()));
		await stays(page, 'Here', 'the comment closed with it');
		await page.keyboard.type('!');
		check((await field(page).inputValue()).includes('!'), 'the field has not the keyboard');
	}, { ...(kind && { kind }) });
}
attempt('by keyboard over words, Size: a press on History closes it alone', async (page) => {
	await begin(page, 'h1', 'Here');
	const items = await openSizeByKeys(page);
	await page.locator('[data-history]').first().click();
	await until(page, 'the menu closed', async () => !(await items.count()));
	await cards(page).waitFor();
	await page.waitForTimeout(600);
	await page.keyboard.press('Escape');
	await until(page, 'History closed', async () => !(await cards(page).count()), 80);
	await stays(page, 'Here', 'the comment closed with the menu');
});

// --- What lies over a comment, and what under it.
const write = async (page: Page, at: At, isTouch: boolean) => { if (isTouch) await page.touchscreen.tap(at.x, at.y); else { await page.mouse.move(at.x - 3, at.y); await page.mouse.click(at.x, at.y); } await field(page).waitFor(); await page.waitForTimeout(500); };
for (const size of ['desktop', 'tablet']) {
	const isTouch = size === 'tablet';
	attempt(`layers: Size by keyboard lies over the comment, ${size}`, async (page) => {
		await write(page, await middle(page, isTouch ? 'li:nth-child(1) h2' : 'h1'), isTouch);
		await field(page).fill('Here');
		await openByKeys(page, byKeys.Size!);
		await shot(page, `layers-menu-${size}`);
		const isOver = await page.getByRole('menuitemradio').evaluateAll((all) => all.every((one) => { const { left, top, width, height } = one.getBoundingClientRect(); return [0.1, 0.5, 0.9].every((by) => one.contains(document.elementFromPoint(left + width * by, top + height / 2))); }));
		check(isOver, 'something lies over the menu');
	}, { size });
	attempt(`layers: a comment’s own menu lies over it, ${size}`, async (page) => {
		const number = pin(page, /^Comment 1/);
		if (isTouch) await number.tap(); else await number.click();
		const more = popover(page).getByRole('button', { name: 'More actions' });
		if (isTouch) await more.tap(); else await more.click();
		const items = page.getByRole('menuitem');
		await items.first().waitFor();
		await page.waitForTimeout(500);
		await shot(page, `layers-own-menu-${size}`);
		check(await items.evaluateAll((all) => all.every((one) => { const { left, top, width, height } = one.getBoundingClientRect(); return one.contains(document.elementFromPoint(left + width / 2, top + height / 2)); })), 'something lies over its menu');
	}, { size });
	attempt(`layers: a comment lies over what a turn that failed says, and the numbers, ${size}`, async (page, _, tell) => {
		await fail(page, saying.longer);
		if (await list(page).count()) { await page.keyboard.press('Escape'); await until(page, 'the list closed', async () => !(await list(page).count())); }
		await page.waitForTimeout(400);
		const at = await box(notice(page));
		for (const by of [20, 90]) {
			await write(page, { x: at.x + at.width / 2, y: at.y + at.height + by }, isTouch);
			const { under, over } = await around(popover(page));
			tell(`under it: ${under.join(', ') || 'none'}; over it: ${over.join(', ') || 'none'}`);
			await shot(page, `layers-notice-${by}-${size}`);
			check(!over.length, 'something lies over it');
			await page.keyboard.press('Escape');
			await closed(page, 'closed');
		}
		for (const part of ['h1', '#change', '#pay']) {
			const where = await middle(page, part);
			if ((await page.evaluate(({ x, y }) => !document.elementFromPoint(x, y)?.closest('.glass'), where))) continue;
			await write(page, where, isTouch);
			const { under, over } = await around(popover(page));
			tell(`${part}, under it: ${under.join(', ') || 'none'}; over it: ${over.join(', ') || 'none'}`);
			await shot(page, `layers-notice-${part.replace('#', '')}-${size}`);
			check(!over.length, 'something lies over it');
			await page.keyboard.press('Escape');
			await closed(page, 'closed');
		}
	}, { kind: 'three', path: '/open/order', size, after: true });
	attempt(`layers: a comment lies over a number and the way back from zooming, ${size}`, async (page, _, tell) => {
		/** Writes longer and longer on the last button there's room beside, till it meets what it's to lie over. */
		const meets = async (what: Locator, name: RegExp) => {
			const its = await box(what);
			const adds = await inside(page).locator('li button').all();
			const places = (await Promise.all(adds.map((one) => one.boundingBox()))).filter((one) => one !== null).filter((one) => one.y + one.height < its.y + 4 && one.y > 120).sort((a, b) => b.y - a.y);
			for (const at of places.slice(0, 3)) {
				await write(page, { x: Math.min(at.x + at.width / 2, its.x + its.width), y: at.y + at.height / 2 }, isTouch);
				for (let n = 1; n <= 7; n++) {
					await field(page).fill(Array(n).fill('Here').join('\n'));
					await page.waitForTimeout(250);
					const { under, over } = await around(popover(page));
					check(!over.length, `over it: ${over.join(', ')}`);
					if (!under.some((one) => name.test(one))) continue;
					tell(`it lies over ${under.join(', ')}`);
					await shot(page, `layers-over-${name.source.replace(/\W+/g, '')}-${size}`);
					await page.keyboard.press('Escape');
					await closed(page, 'closed');
					return;
				}
				await page.keyboard.press('Escape');
				await closed(page, 'closed');
			}
			throw new Error(`It never met ${name}`);
		};
		await page.waitForTimeout(900);
		await meets(pin(page, /^Comment 1/), /^Comment 1/);
		// To its right, so the buttons there stay in sight, with room under one.
		const its = await box(glass(page)); const from = { x: its.x + its.width - 30, y: its.y + 215 };
		await page.mouse.move(from.x, from.y);
		await page.keyboard.down('Control');
		for (let n = 0; n < 2; n++) { await page.mouse.wheel(0, -30); await page.waitForTimeout(30); }
		await page.keyboard.up('Control');
		await button(page, /^Zoomed to/).waitFor();
		await page.waitForTimeout(500);
		await meets(button(page, /^Zoomed to/), /^Zoomed to/).catch((error: Error) => { if (!error.message.startsWith('It never met')) throw error; tell('it opens clear of the way back from zooming'); });
	}, { size, path: '/open/order', ...(isTouch && { only: /^(chromium|firefox)/ }) });
}
attempt('layers: a tooltip lies over a comment', async (page) => {
	await pin(page, /^Comment 1/).click();
	await popover(page).getByRole('button', { name: 'More actions' }).hover();
	await page.waitForTimeout(1200);
	const tip = page.locator('[data-tg-tooltip]').first();
	await tip.waitFor();
	await shot(page, 'layers-tooltip');
	const [its, under] = [await tip.evaluate((node) => Number(getComputedStyle(node).zIndex)), await popover(page).evaluate((node) => Number(getComputedStyle(node).zIndex))];
	check(its > under, `it is at ${its}, the comment at ${under}`);
});

// --- What wasn't kept.
attempt('put away as it is being sent and that fails, it is there again with its words', async (page, app) => {
	await begin(page, 'h1', 'Bigger');
	await page.route('**/comments', async (route) => { await new Promise((go) => setTimeout(go, 700)); await route.abort(); });
	await field(page).press('Enter');
	await page.waitForTimeout(100);
	await chatBox(page).click();
	await page.getByText('Not saved. Check that artifacts is open').waitFor();
	await field(page).waitFor();
	check((await field(page).inputValue()) === 'Bigger', 'its words are gone');
	await shot(page, 'not-saved');
	await page.unroute('**/comments');
	await field(page).press('Enter');
	await until(page, 'it is kept', () => saved(app, 'Bigger'));
	await closed(page, 'closed');
});
const label = (page: Page) => undoOf(page).first().evaluate((node) => { const ring = node.querySelector<SVGElement>('.time-left'); return ring ? getComputedStyle(ring).animationPlayState : 'no ring'; });
for (const how of ['press', 'shortcut']) attempt(`the note’s Undo that fails can be pressed again, by ${how}`, async (page, app, tell) => {
	const words = 'Show the total on this button';
	await pin(page, /^Comment 1/).click();
	await popover(page).getByRole('button', { name: 'More actions' }).click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	const undo = undoOf(popover(page));
	await undo.waitFor();
	await page.waitForTimeout(2500);
	await undo.evaluate((node) => { (node as HTMLElement).dataset.first = 'yes'; });
	await page.route('**/comments/**', async (route) => { await new Promise((go) => setTimeout(go, 500)); await route.abort(); });
	if (how === 'press') await undo.click();
	else { await page.mouse.move(700, 700); await page.keyboard.press('ControlOrMeta+z'); }
	await popover(page).getByText('Not brought back. Check that artifacts is open, then try again.').waitFor();
	tell(`${(await undo.getAttribute('data-first')) ? 'the same button' : 'another button'}, its ring ${await label(page)}, the keyboard on ${await has(page)}`);
	await shot(page, `undo-failed-${how}`);
	await page.mouse.move(700, 760);
	await page.waitForTimeout(3600);
	check(await undo.count(), 'it had less than its whole time');
	await page.unroute('**/comments/**');
	if (how === 'press') await undo.click();
	else await page.keyboard.press('ControlOrMeta+z');
	await until(page, 'it is back', () => saved(app, words));
	await until(page, 'its note is open', async () => (await popover(page).getByText(words).count()) > 0);
});
for (const where of ['the chat', 'the list']) attempt(`a line’s Undo that fails can be pressed again, in ${where}`, async (page, app, tell) => {
	const words = 'Show the total on this button';
	if (where === 'the list') await button(page, /^All comments/).click();
	const line = page.locator('li[data-comment]').filter({ hasText: words }).last();
	await line.hover();
	await line.getByRole('button', { name: 'More actions' }).click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	const undo = undoOf(line);
	await undo.waitFor();
	await page.waitForTimeout(400);
	await page.route('**/comments/**', (route) => route.abort());
	await undo.click();
	await page.getByText('Not brought back. Check that artifacts is open, then try again.').waitFor();
	tell(`the keyboard on ${await has(page)}`);
	await shot(page, `row-undo-failed-${where === 'the list' ? 'list' : 'chat'}`);
	await page.unroute('**/comments/**');
	await page.waitForTimeout(300);
	await undo.click();
	await until(page, 'it is back', () => saved(app, words));
	await until(page, 'Undo went', async () => !(await undo.count()));
}, { path: where === 'the list' ? '/open/order' : '/' });
attempt('a version’s Undo that fails can be pressed again', async (page) => {
	await letter(page, 'C').click();
	await page.locator('[data-history]').first().click();
	await cards(page).waitFor();
	await page.waitForTimeout(500);
	await button(page, 'Remove C').click();
	const card = page.locator('[data-toast-card]');
	await card.waitFor();
	await until(page, 'C is gone', async () => !(await letter(page, 'C').count()));
	await page.route('**/versions/**', (route) => route.abort());
	await undoOf(card).click();
	const again = card.filter({ hasText: 'C isn’t back.' });
	await again.waitFor();
	await page.waitForTimeout(600);
	await shot(page, 'version-undo-failed');
	await page.unroute('**/versions/**');
	check(await undoOf(again).count(), 'it has no Undo');
	await undoOf(again).click();
	await letter(page, 'C').waitFor();
}, { kind: 'three', size: 'wide' });

// --- The list, a phone's sheet and a tablet's keyboard.
attempt('the list: its button, a press outside, and History over it', async (page) => {
	const toggle = button(page, /^All comments/);
	await toggle.click();
	await list(page).waitFor();
	await toggle.click();
	await until(page, 'its button closed it', async () => !(await list(page).count()));
	await toggle.click();
	await list(page).waitFor();
	await page.locator('[data-history]').first().click();
	await page.waitForTimeout(700);
	await page.locator('[data-history]').first().click();
	await until(page, 'History closed', async () => !(await cards(page).count()), 80);
	check(await list(page).count(), 'History closed the list');
	await page.mouse.click(300, 14);
	await until(page, 'a press outside closed it', async () => !(await list(page).count()));
	await begin(page, 'h1', 'Then the list');
	await toggle.click();
	await list(page).waitFor();
	check((await list(page).innerText()).includes('Then the list'), 'the words are not in it');
}, { path: '/open/order' });
attempt('a phone’s sheet: Cancel drops, a tap on the prototype keeps', async (page) => {
	const tap = async (part: string) => { const { x, y } = await middle(page, part); await page.touchscreen.tap(x, y); };
	await tap('h1');
	await field(page).fill('Kept');
	await page.waitForTimeout(300);
	await page.touchscreen.tap(60, 40);
	await closed(page, 'closed');
	await half(page, 'Kept').waitFor();
	await tap('#change');
	await field(page).waitFor();
	await field(page).fill('Dropped');
	await button(page, 'Cancel').tap();
	await closed(page, 'closed');
	check(!(await half(page, 'Dropped').count()), 'it was kept');
}, { path: '/open/order', size: 'phone' });
attempt('with a tablet’s keyboard up, the box is over it and on the stage', async (page) => {
	await page.addInitScript(() => {
		if (window !== top) return;
		const fake = new EventTarget();
		const its = { offsetLeft: () => 0, offsetTop: () => 0, scale: () => 1, width: () => innerWidth, height: () => innerHeight - ((window as never as { keys?: number }).keys ?? 0) };
		for (const [name, get] of Object.entries(its)) Object.defineProperty(fake, name, { get });
		Object.defineProperty(window, 'visualViewport', { value: fake });
	});
	await page.reload();
	await settled(page);
	await page.waitForTimeout(400);
	const up = (keys: number) => page.evaluate((keys) => { (window as never as { keys: number }).keys = keys; visualViewport?.dispatchEvent(new Event('resize')); }, keys);
	for (const part of ['li:nth-child(8) h2', 'li:nth-child(3) h2', 'h1']) {
		const at = await middle(page, part);
		await page.touchscreen.tap(at.x, at.y);
		await field(page).waitFor();
		await up(420);
		await page.waitForTimeout(500);
		await field(page).fill('Say how many are left of it, and gray it out once there are none, so nobody asks for one that is sold out');
		await page.waitForTimeout(400);
		const [its, stage] = [await box(popover(page)), await box(page.locator('.stage'))];
		check(its.y >= stage.y && its.y + its.height <= 1180 - 420, `${part}: the box ${JSON.stringify(its)} is not between ${stage.y} and 760`);
		await up(0);
		await page.waitForTimeout(400);
		check(await field(page).count(), 'it closed with the keyboard');
		await page.keyboard.press('Escape');
		await closed(page, 'closed');
	}
}, { size: 'tablet', path: '/open/order' });

// --- The notice.
const scroller = (page: Page) => page.locator('[data-banner-scroll]');
const top = (page: Page) => scroller(page).evaluate((node) => Math.round(node.scrollTop));
for (const size of ['phone', 'small', 'desktop']) attempt(`a long notice scrolls by the keyboard, and closes: ${size}`, async (page, _, tell) => {
	await fail(page, saying.longer);
	await page.waitForTimeout(400);
	const [at, all] = [await box(notice(page)), page.viewportSize()];
	tell(`${Math.round(at.width)}×${Math.round(at.height)} at ${Math.round(at.y)} of ${all?.height}`);
	await shot(page, `notice-long-${size}`);
	check(all && at.y >= 0 && at.y + at.height <= all.height, 'it leaves the screen');
	const isLong = await scroller(page).evaluate((node) => node.scrollHeight > node.clientHeight + 1);
	if (size !== 'desktop') check(isLong, 'it has nothing to scroll');
	if (isLong) {
		for (let n = 0; n < 20 && !(await scroller(page).evaluate((node) => node === document.activeElement)); n++) await page.keyboard.press('Tab');
		check(await scroller(page).evaluate((node) => node === document.activeElement), 'Tab does not reach it');
		await page.keyboard.press('ArrowDown');
		await until(page, 'an arrow scrolls it', async () => (await top(page)) > 0);
		await shot(page, `notice-scrolled-${size}`);
		await page.keyboard.press('End');
		await until(page, 'End goes to its end', () => scroller(page).evaluate((node) => node.scrollTop + node.clientHeight >= node.scrollHeight - 2));
		check(await page.getByRole('button', { name: 'Close this notice' }).isVisible(), 'its close button went');
	}
	await page.getByRole('button', { name: 'Close this notice' }).click();
	await until(page, 'it closed', async () => !(await notice(page).count()));
}, { kind: 'three', path: '/open/order', size, after: true });
/** What scrolls in the notice: a part of it now, all of it before. */
const mover = (page: Page) => page.locator('[data-banner-scroll], [role="status"].z-2').first();
for (const start of ['with the list open', 'on its own']) attempt(`a long notice scrolls by a finger, and the page under it stays: ${start}`, async (page, _, tell) => {
	await fail(page, saying.longer);
	await list(page).waitFor();
	await page.waitForTimeout(600);
	if (start === 'on its own') { await page.keyboard.press('Escape'); await until(page, 'the list closed', async () => !(await list(page).count())); await page.waitForTimeout(400); }
	const cdp = await page.context().newCDPSession(page);
	const at = () => mover(page).evaluate((node) => Math.round(node.scrollTop));
	const pageTop = () => inside(page).locator('html').evaluate(() => scrollY);
	const was = await pageTop();
	const swipe = async () => {
		const its = await box(notice(page));
		const x = its.x + 100;
		const from = its.y + its.height - 60;
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from }] });
		for (let n = 1; n <= 12; n++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: from - n * 5 }] }); await page.waitForTimeout(16); }
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await page.waitForTimeout(500);
	};
	const tops: number[] = [];
	for (let n = 0; n < 6; n++) { await swipe(); tops.push(await at()); }
	tell(`after each swipe it is at ${tops.join(', ')}`);
	await shot(page, `notice-swiped-${start.replace(/\W+/g, '-')}`);
	check((tops[0] ?? 0) > 25, 'the first swipe did not scroll it');
	check((tops.at(-1) ?? 0) > (tops[0] ?? 0), 'it does not go on');
	check((await pageTop()) === was, 'the page under it scrolled');
	check(!(await field(page).count()), 'it began a comment');
	check(await notice(page).count(), 'it closed');
}, { kind: 'three', path: '/open/order', size: 'small', only: /^chromium/ });
for (const size of ['phone', 'small']) attempt(`a notice over a phone’s tools keeps a line, and its button: ${size}`, async (page, _, tell) => {
	await fail(page, saying.longer);
	// Its list came up by itself, over the round button.
	await page.keyboard.press('Escape');
	await until(page, 'the list closed', async () => !(await list(page).count()));
	await page.locator('.place button').tap();
	await page.getByRole('dialog', { name: 'Tools' }).waitFor();
	await page.waitForTimeout(700);
	const [at, tools] = [await box(notice(page)), await box(page.getByRole('dialog', { name: 'Tools' }))];
	tell(`it ends at ${Math.round(at.y + at.height)}, the tools start at ${Math.round(tools.y)}, its words have ${Math.round((await box(scroller(page))).height)}`);
	await shot(page, `notice-tools-${size}`);
	check(at.y + at.height <= tools.y, 'they overlap');
	check((await box(scroller(page))).height >= 20, 'it shows no line');
}, { kind: 'three', path: '/open/order', size, after: true });
for (const size of ['phone', 'desktop']) attempt(`the first notice, and its OK: ${size}`, async (page) => {
	const { x, y } = await middle(page, '#change');
	if (size === 'phone') await page.touchscreen.tap(x, y);
	else await page.mouse.click(x, y);
	await field(page).waitFor();
	await page.waitForTimeout(400);
	await field(page).fill('Say when');
	if (size === 'phone') await button(page, /^Add comment/).tap();
	else await page.keyboard.press('Enter');
	await notice(page).waitFor();
	await page.waitForTimeout(400);
	const [ok, words] = [await box(notice(page).getByRole('button', { name: 'OK', exact: true })), await box(scroller(page))];
	check(ok.y >= words.y + words.height - 6, 'its button is not below its words');
	await shot(page, `notice-first-${size}`);
	await notice(page).getByRole('button', { name: 'OK', exact: true }).click();
	await until(page, 'it closed', async () => !(await notice(page).count()));
}, { path: '/open/order', size, knows: false, after: true });

// --- #27: what's the kit's own now.
/** A key as Safari sends the one that ends a composed word: no letters are composed any more, and 229 alone says so. */
const asSafari = (what: Locator, key: string) => what.evaluate((node, key) => { const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }); Object.defineProperty(event, 'keyCode', { value: 229 }); return node.dispatchEvent(event); }, key);
const layers = (page: Page) => page.locator('[data-tg-popover-surface]');
const menuOf = (page: Page, name: string) => page.getByRole('menu', { name, exact: true });
const ways: Record<string, { opens: (page: Page) => Locator; shows: (page: Page) => Locator }> = {
	Size: { opens: (page) => button(page, /^Size: /), shows: (page) => menuOf(page, 'Size') },
	'the versions': { opens: (page) => button(page, /^Version: /), shows: (page) => menuOf(page, 'Version') },
	'the agents': { opens: (page) => button(page, /^Agent: /), shows: (page) => menuOf(page, 'Agent') },
	'the prototypes': { opens: (page) => button(page, /^Prototype: /), shows: (page) => menuOf(page, 'Prototype') },
	'the phone’s code': { opens: (page) => button(page, /^Open on a phone/), shows: (page) => page.getByRole('dialog', { name: 'Open on a phone' }) },
};
const wayOf = (name: string) => { const way = ways[name]; if (!way) throw new Error(name); return way; };
for (const size of ['desktop', 'tablet']) for (const [a, b] of [['Size', 'the versions'], ['Size', 'the phone’s code'], ['the agents', 'Size'], ['the phone’s code', 'Size'], ['the versions', 'the agents'], ['the prototypes', 'Size']] as const) {
	attempt(`27: ${a} open, a press that opens ${b} leaves that alone, ${size}`, async (page) => {
		const press = (what: Locator) => (size === 'tablet' ? what.tap() : what.click());
		await press(wayOf(a).opens(page));
		await wayOf(a).shows(page).first().waitFor();
		await page.waitForTimeout(400);
		await press(wayOf(b).opens(page));
		await wayOf(b).shows(page).first().waitFor();
		await until(page, `${a} closed`, async () => !(await wayOf(a).shows(page).count()));
		await page.waitForTimeout(400);
		check((await layers(page).count()) === 1, `${await layers(page).count()} are open`);
		await press(wayOf(b).opens(page));
		await until(page, 'its own button closes it', async () => !(await layers(page).count()));
	}, { kind: 'nine', size });
}
for (const [a, b] of [['Size', 'the versions'], ['the agents', 'Size'], ['Size', 'the phone’s code']] as const) attempt(`27: ${a} open over words, a press that opens ${b} closes ${a} alone`, async (page, _, tell) => {
	await begin(page, 'h1', 'Here');
	await wayOf(a).opens(page).evaluate((node) => (node as HTMLElement).focus());
	await page.keyboard.press('Enter');
	await wayOf(a).shows(page).first().waitFor();
	await page.waitForTimeout(500);
	await wayOf(b).opens(page).click();
	await wayOf(b).shows(page).first().waitFor();
	await until(page, `${a} closed`, async () => !(await wayOf(a).shows(page).count()));
	await stays(page, 'Here', 'the comment closed with it');
	tell(`${await layers(page).count()} are open: the comment and ${b}`);
	await page.keyboard.press('Escape');
	await until(page, `${b} closed`, async () => !(await wayOf(b).shows(page).count()));
	await stays(page, 'Here', 'Escape took the comment too');
}, { kind: 'nine' });
for (const [where, find] of Object.entries({ ...ends, 'the prototype': bare, 'the box itself': async (page: Page) => center(field(page)) })) attempt(`27: a press on Undo the last line let go over ${where} takes nothing back, and the words stay`, async (page, _, tell) => {
	if (find === gray) await asPhone(page);
	const at = await middle(page, 'li:nth-child(2)');
	await draw(page, wave(at.x - 80, at.y));
	await field(page).waitFor();
	await field(page).fill('Here');
	await page.waitForTimeout(400);
	await hear(page);
	await slide(page, await center(button(page, 'Undo the last line')), await find(page));
	tell(`the button came up on: ${await heardOn(page)}`);
	await stays(page, 'Here', 'it closed');
	check((await lines(page)) === 1, `it has ${await lines(page)} lines`);
	await button(page, 'Undo the last line').click();
	await until(page, 'a whole press takes it back', async () => !(await lines(page)));
	await stays(page, 'Here', 'it closed');
});
attempt('27: a right-click on Undo the last line leaves the words', async (page) => {
	const at = await middle(page, 'li:nth-child(2)');
	await draw(page, wave(at.x - 80, at.y));
	await field(page).waitFor();
	await field(page).fill('Here');
	await page.waitForTimeout(300);
	await button(page, 'Undo the last line').click({ button: 'right' });
	await stays(page, 'Here', 'it closed');
});
attempt('27: Escape in the chat’s field keeps the words of a comment', async (page) => {
	await begin(page, 'h1', 'Later');
	await chatBox(page).evaluate((node) => (node as HTMLElement).focus());
	await page.keyboard.press('Escape');
	await closed(page, 'closed');
	await half(page, 'Later').waitFor();
});
for (const size of ['desktop', 'phone']) attempt(`27: Enter and Escape that end a composed word in a comment, as Safari sends them: ${size}`, async (page, app) => {
	const path = size === 'phone';
	if (path) { const { x, y } = await middle(page, 'h1'); await page.touchscreen.tap(x, y); await field(page).waitFor(); await field(page).fill('にほん'); } else await begin(page, 'h1', 'にほん');
	check(await asSafari(field(page), 'Enter'), 'Enter was taken');
	await stays(page, 'にほん', 'Enter sent it');
	check(!saved(app, 'にほん'), 'it was kept as said');
	check(await asSafari(field(page), 'Escape'), 'Escape was taken');
	await stays(page, 'にほん', 'Escape closed it');
	await field(page).press('Enter');
	await closed(page, 'a plain Enter adds it');
	await until(page, 'it is kept', () => saved(app, 'にほん'));
}, size === 'phone' ? { size, path: '/open/order' } : {});
const turnsOf = (app: Running) => ((kept(app, 'chat.json') ?? { turns: [] }) as { turns: unknown[] }).turns.length;
attempt('27: Enter that ends a composed word in the chat, as Safari sends it, sends nothing', async (page, app, tell) => {
	const was = turnsOf(app);
	await chatBox(page).fill('にほん');
	await asSafari(chatBox(page), 'Enter');
	await page.waitForTimeout(900);
	const isSent = turnsOf(app) !== was || (await chatBox(page).inputValue()) !== 'にほん';
	tell(isSent ? 'it is sent, half written' : 'it is not sent');
	check(!isSent, 'it was sent');
	await chatBox(page).press('Enter');
	await until(page, 'a plain Enter sends it', () => turnsOf(app) === was + 1);
});
for (const [how, does] of [['as Safari sends it', asSafari], ['as Chrome does', composed]] as const) attempt(`27: Escape that drops composed letters in the chat leaves an open comment, ${how}`, async (page, _, tell) => {
	await begin(page, 'h1', 'Here');
	await chatBox(page).evaluate((node) => (node as HTMLElement).focus());
	await does(chatBox(page), 'Escape');
	await page.waitForTimeout(500);
	tell((await field(page).count()) ? 'it stays open' : 'it is put away');
	await stays(page, 'Here', 'it closed');
	await page.keyboard.press('Escape');
	await closed(page, 'a plain Escape puts it away');
	await half(page, 'Here').waitFor();
});
attempt('27: a word really composed, in the chat and in a comment', async (page, app, tell) => {
	const keys = await page.context().newCDPSession(page);
	const compose = (text: string) => keys.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
	await page.evaluate(() => addEventListener('keydown', ({ key, isComposing, keyCode }) => { document.body.dataset.keys = `${document.body.dataset.keys ?? ''} ${key} ${isComposing} ${keyCode}`; }, true));
	const was = turnsOf(app);
	await chatBox(page).focus();
	await compose('にほ');
	await page.keyboard.press('Enter');
	await page.waitForTimeout(500);
	check(turnsOf(app) === was, 'Enter sent it');
	await chatBox(page).fill('');
	await begin(page, 'h1', 'Here');
	await field(page).focus();
	await compose('にほ');
	await page.keyboard.press('Escape');
	await page.waitForTimeout(500);
	check(await field(page).count(), 'Escape closed it');
	tell(`heard: ${await page.evaluate(() => document.body.dataset.keys)}`);
}, { only: /^chromium/ });
attempt('27: a pick in the comment’s own menu closes the menu alone: Edit, then Delete', async (page) => {
	await begin(page, 'h1', 'Bigger');
	await field(page).press('Enter');
	await closed(page, 'closed');
	const its = pin(page, /^Comment \d+.*Bigger/);
	const pick = async (name: string) => { await popover(page).getByRole('button', { name: 'More actions' }).click(); await page.getByRole('menuitem', { name }).click(); await until(page, 'the menu closed', async () => !(await page.getByRole('menuitem').count())); };
	await its.click();
	await pick('Edit');
	await stays(page, 'Bigger', 'the note closed with its menu');
	await page.keyboard.press('Escape');
	await popover(page).getByText('Bigger').first().waitFor();
	await pick('Delete');
	await undoOf(popover(page)).waitFor();
	check((await popover(page).count()) === 1, 'the note closed with its menu');
	await undoOf(popover(page)).click();
	await popover(page).getByText('Bigger').first().waitFor();
	await popover(page).getByRole('button', { name: 'Resolve' }).click();
	await popover(page).getByText('Comment resolved').waitFor();
});
attempt('27: Try again leaves the phone’s code open, till it is there', async (page, _, tell) => {
	const code = wayOf('the phone’s code');
	await page.route('**/phones', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
	await code.opens(page).click();
	await code.shows(page).getByText('Phones couldn’t be let in').waitFor();
	const again = code.shows(page).getByRole('button', { name: 'Try again' });
	await again.click();
	await page.waitForTimeout(600);
	check(await again.count(), 'it closed');
	await page.unroute('**/phones');
	await again.click();
	await until(page, 'it was tried', async () => !(await code.shows(page).getByText('Phones couldn’t be let in').count()));
	check(await code.shows(page).count(), 'it closed as it was let in');
	tell(`it says: ${(await code.shows(page).innerText()).split('\n')[0]}`);
	const off = code.shows(page).getByRole('button', { name: 'Turn off' });
	if (await off.count()) { await off.click(); await until(page, 'Turn off closes it', async () => !(await code.shows(page).count())); }
});
attempt('27: the agents’ menu stands by its button, at work too', async (page, _, tell) => {
	const { opens, shows } = wayOf('the agents');
	for (const isWorking of [false, true]) {
		if (isWorking) { await chatBox(page).fill('Make the prices bigger, and take your time'); await page.keyboard.press('Enter'); await button(page, 'Stop').waitFor(); await page.waitForTimeout(400); }
		await opens(page).click();
		await shows(page).waitFor();
		await page.waitForTimeout(600);
		const [its, by] = [await box(layers(page)), await box(opens(page))];
		tell(`${isWorking ? 'at work' : 'at rest'}: ${Math.round((by.y - its.y - its.height) * 10) / 10} over it, ${Math.round((its.x - by.x) * 10) / 10} from its left`);
		check(Math.abs(by.y - its.y - its.height - 8) < 1.5 && Math.abs(its.x - by.x) < 1.5, 'it is elsewhere');
		await page.keyboard.press('Escape');
		await until(page, 'closed', async () => !(await layers(page).count()));
	}
}, { size: 'narrow' });
attempt('27: the notice’s close button says what it closes', async (page, _, tell) => {
	await fail(page, saying.short);
	const its = notice(page).getByRole('button');
	tell(`it is called “${await its.first().getAttribute('aria-label')}”`);
	await notice(page).getByRole('button', { name: 'Close this notice' }).click();
	await until(page, 'it closed', async () => !(await notice(page).count()));
}, { path: '/open/order' });

const only = process.env.ONLY ? new RegExp(process.env.ONLY) : /./;
const [part = 0, parts = 1] = (process.env.PART ?? '0/1').split('/').map(Number);
let wrong = 0;
const picked = tries.filter((one) => only.test(one.name) && (one.only?.test(engine) ?? true) && !(one.after && isBefore)).filter((_, at) => at % parts === part);
await all(picked.map(({ name, does, kind = 'one', path = '/', size = 'desktop', knows = true, before }, at) => async () => {
	const data = join(out, `data-own-${part}-${at}`);
	mkdirSync(data, { recursive: true });
	fill(data, kind);
	writeFileSync(join(data, 'server.json'), JSON.stringify({ told: knows }));
	before?.(data);
	const app = await run(kind, { data, isFilled: true });
	const page = await open(app, path, { ...widths[size] });
	const errors: string[] = [];
	const told: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	try {
		await inside(page).locator('h1').first().waitFor();
		await does(page, app, (what) => told.push(what));
		if (errors.length) throw new Error(`the page: ${errors.join(' · ')}`);
		console.log(`ok    ${name}`);
	} catch (error) {
		wrong++;
		console.log(`WRONG ${name}: ${(error as Error).message.split('\n').slice(0, 3).join(' ')}`);
		await page.screenshot({ path: join(out, 'failed', `${name.replace(/\W+/g, '-').slice(0, 60)}-${engine}.png`) }).catch(() => undefined);
	}
	for (const what of told) console.log(`      ${what}`);
	await page.context().close().catch(() => undefined);
	await app.stop();
}), 4);
void [frame, row];
console.log(wrong ? `\n${wrong} went wrong` : '\nAll as it should be');
if (wrong && !isBefore) process.exitCode = 1;
await quit();
