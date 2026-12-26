// Versions and their history, tried as someone would, by mouse, keyboard and touch.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContextOptions, Page } from '@playwright/test';
import { bigger } from './pages.ts';
import { all, button, choice, files, frame, inside, isSafari, type Kind, kept, letter, middle, open, out, quit, type Running, row, run, settled, widths } from './app.ts';

mkdirSync(join(out, 'failed'), { recursive: true });
type Try = { name: string; kind?: Kind; path?: string; size?: string; group: string; more?: BrowserContextOptions; does: (page: Page, app: Running) => Promise<unknown> };
const tries: Try[] = [];
let group = 'making';
const attempt = (name: string, does: Try['does'], more: Omit<Try, 'name' | 'does' | 'group'> = {}) => tries.push({ name, does, group, ...more });
function check(is: unknown, what: string): asserts is { if (!is) throw new Error(what); }
const until = async (page: Page, what: string, is: () => Promise<unknown> | unknown, tries = 60) => {
	for (let tried = 0; tried < tries; tried++) { if (await Promise.resolve(is()).catch(() => false)) return; await page.waitForTimeout(100); }
	throw new Error(`Not so: ${what}`);
};
const message = (page: Page) => page.getByRole('textbox', { name: /^Message to/ });
const ask = async (page: Page, words: string) => { await message(page).fill(words); await page.keyboard.press('Enter'); };
const field = (page: Page) => page.getByRole('textbox', { name: 'Your comment' });
const past = (page: Page) => button(page, /^History/);
const shows = (page: Page, version: string, step?: number) => until(page, `${version} v${step} shows`, async () => ((await frame(page).getAttribute('title')) ?? '').endsWith(`version ${version}, v${step ?? 1}`));
const names = (page: Page) => page.locator('fieldset[aria-label="Version"]').getByRole('tab').evaluateAll((ones) => ones.map((one) => one.textContent?.trim().replace(/\s*v\d+$/, '')));
const asks = (page: Page, words: string) => until(page, `the box says “${words}”`, async () => (await message(page).getAttribute('placeholder')) === words);
const chat = (page: Page) => page.getByRole('region', { name: 'Chat with your agent' }).innerText();
const comment = async (page: Page, words: string, selector = '#pay') => { const { x, y } = await middle(page, selector); await page.mouse.click(x, y); await field(page).fill(words); await page.keyboard.press('Enter'); await until(page, 'it closed', async () => (await field(page).count()) === 0); };
const pins = (page: Page) => page.locator('.markup').getByRole('button', { name: /^Comment \d+,/ });
const count = (page: Page) => page.getByRole('button', { name: /^All comments/ }).evaluateAll((ones) => ones[0]?.textContent?.trim() ?? '0');
const isDone = (page: Page) => until(page, 'the agent is done', async () => (await button(page, 'Stop').count()) === 0, 200);

attempt('three versions of a new one: each shows as it’s ready, and A is never moved away from', async (page, app) => {
	await ask(page, 'Make an order page for Riverside Coffee, slowly. Show me three versions.');
	await until(page, 'the draft of A', async () => (await inside(page).locator('h1').count()) === 1, 100);
	await button(page, 'A is ready').waitFor({ timeout: 9000 }); check(!(await chat(page)).includes('v1 is ready'), 'it said v1 first');
	check((await page.locator('fieldset[aria-label="Version"]').count()) === 0, 'there is a switch with only one');
	await until(page, 'B is being written', async () => /is (writing|thinking)|writing B, 2 of 3/.test(await chat(page)));
	await until(page, '“writing B, 2 of 3”', async () => (await chat(page)).includes('writing B, 2 of 3'));
	await until(page, 'A and B', async () => (await names(page)).join('') === 'AB', 100);
	await shows(page, 'A', 1);
	await until(page, 'all three', async () => (await names(page)).join('') === 'ABC', 100);
	await shows(page, 'A', 1); await isDone(page);
	const said = await chat(page);
	for (const one of ['A is ready', 'B is ready', 'C is ready', 'in one list', 'big tiles you press', 'where to pick up']) check(said.includes(one), `the chat doesn’t say “${one}”: ${said}`);
	await asks(page, 'Ask for a change to A…');
	const notes = kept(app, 'versions.json', 'make-an-order-page-for-riverside-coffee'); check(notes?.B?.is === 'Big tiles', JSON.stringify(notes));
	const told = app.heard().map(({ asked }) => asked);
	check(told[1]?.includes('They have A now: leave that page alone.') && told[1].includes('Now make version B, “Big tiles”: one whole page, in B.html.'), told[1] ?? 'nothing');
	check(told.length === 3, `${told.length} messages`);
}, { kind: 'empty' });
attempt('all of them written in one go still show', async (page) => {
	await ask(page, 'An order page, three versions all at once'); await until(page, 'all three', async () => (await names(page)).join('') === 'ABC', 100); await isDone(page);
	check(/A is ready\s+B is ready\s+C is ready/.test(await chat(page)), await chat(page));
}, { kind: 'empty' });
attempt('stopped at C: A and B stay, and Ask again makes the third', async (page, app) => {
	await ask(page, 'An order page, slowly, three versions'); await until(page, 'A and B', async () => (await names(page)).join('') === 'AB', 150);
	await button(page, 'Stop').click(); await page.getByText('You stopped this. A and B stay.').waitFor();
	const id = 'an-order-page-slowly-three-versions';
	check(Object.keys(files(app, id)).join() === 'A/1,B/1', Object.keys(files(app, id)).join());
	await button(page, 'Ask again').click(); await until(page, 'more', async () => (await names(page)).length > 2, 150); await isDone(page);
	const brief = app.heard().find(({ asked }) => asked.includes('others/B.html'))?.asked ?? '';
	check(brief.includes('index.html is version A at v1'), brief || 'it was not told of B');
	check((await chat(page)).includes('B is ready'), 'the chat lost what was made');
}, { kind: 'empty' });
attempt('a limit at the third keeps the two, and says so', async (page) => {
	await ask(page, 'An order page, three versions, limit at the third'); await page.getByText("You've reached your limit").first().waitFor({ timeout: 9000 });
	check((await names(page)).join('') === 'AB', (await names(page)).join('')); check((await chat(page)).includes('A and B stay.'), await chat(page));
}, { kind: 'empty' });
attempt('killed while B is made: A is there when it opens again, and nothing half made', async (page, app) => {
	await ask(page, 'An order page, very slowly, three versions'); await button(page, 'A is ready').waitFor({ timeout: 20_000 });
	await page.waitForTimeout(5200); await app.stop('SIGKILL');
	const id = 'an-order-page-very-slowly-three-versions';
	check(Object.keys(files(app, id)).join() === 'A/1', Object.keys(files(app, id)).join());
	const back = await app.again(); await page.goto(back.link); await settled(page); await shows(page, 'A', 1);
	const said = await chat(page); check(said.includes('The app closed before this was done.') && said.includes('v1 stays.') && said.includes('v1 is ready'), said);
	await button(page, 'Ask again').click(); await until(page, 'the rest', async () => (await names(page)).join('').startsWith('AB'), 250); await back.stop();
}, { kind: 'empty' });
attempt('another version gets the next letter, opens when it’s ready, and leaves the rest alone', async (page, app) => {
	const before = files(app);
	await letter(page, 'B').click(); await shows(page, 'B', 3); await asks(page, 'Ask for a change to B…');
	await ask(page, 'Another version with a map'); await shows(page, 'D', 1); await isDone(page);
	check((await names(page)).join('') === 'ABCD', (await names(page)).join('')); await asks(page, 'Ask for a change to D…');
	const after = files(app); for (const [name, text] of Object.entries(before)) check(after[name] === text, `${name} changed`);
	check(Object.keys(after).length === Object.keys(before).length + 1, Object.keys(after).join());
	const { asked = '' } = app.heard().at(-1) ?? {};
	for (const one of ['index.html is version B at v3, as they see it now.', 'version A at v1 (A plain list) as others/A.html', 'version C at v1 (The map first) as others/C.html', 'is D.html, and the ones after it E.html, F.html']) check(asked.includes(one), `not told “${one}”: ${asked}`);
}, { kind: 'three' });
attempt('a mix reads the others and adds a version', async (page, app) => {
	await letter(page, 'B').click(); await ask(page, "B with A's header"); await shows(page, 'D', 1);
	check(files(app)['D/1']?.includes('header{background:#14532d'), 'it did not find A’s page in others/'); check(Object.keys(files(app)).length === 6, 'more than one page came');
}, { kind: 'three' });
attempt('it stays on this one while something’s being written about it', async (page) => {
	await ask(page, 'Another version, slowly'); await message(page).fill('And also');
	await until(page, 'D is there', async () => (await names(page)).join('') === 'ABCD', 100); await page.waitForTimeout(400);
	await shows(page, 'A', 1); check((await message(page).inputValue()) === 'And also', 'the words went'); await message(page).fill('');
	await ask(page, 'Another version, slowly'); const { x, y } = await middle(page, '#pay'); await page.mouse.click(x, y); await field(page).fill('Half');
	await until(page, 'E is there', async () => (await names(page)).join('') === 'ABCDE', 100); await page.waitForTimeout(400); check((await field(page).inputValue()) === 'Half', 'the comment went'); await shows(page, 'A', 1);
}, { kind: 'three', size: 'wide' });

attempt('letters that aren’t its own: a removed one’s gets another, and none it planned is lost', async (page, app) => {
	await letter(page, 'B').click(); await shows(page, 'B', 3); await past(page).click(); await page.getByRole('menuitem', { name: 'Remove B' }).click(); await until(page, 'B is gone', async () => (await names(page)).join('') === 'AC');
	await ask(page, 'Two more, with letters of your own'); await isDone(page); await until(page, 'both', async () => (await names(page)).length === 4, 100);
	const notes = kept(app, 'versions.json'); const all = Object.entries(notes).filter(([, one]) => ['Cards', 'Map'].includes((one as { is: string }).is)).map(([one, note]) => `${one}: ${(note as { is: string }).is}`); console.log(`   ${all.join(', ')}`); check(all.length === 2 && notes.B.removed, JSON.stringify(notes));
}, { kind: 'three' });
attempt('one that plans nine makes six', async (page) => {
	await ask(page, 'Nine more, please'); await isDone(page); await page.waitForTimeout(500); const now = await page.evaluate(() => fetch('/').then(() => 0)); void now;
	await until(page, 'nine in all', async () => { await page.setViewportSize({ width: 1900, height: 900 }); return (await names(page)).join('') === 'ABCDEFGHI'; }, 100);
}, { kind: 'three' });

group = 'using';
const versionsNow = (app: Running) => { const notes = kept(app, 'versions.json') ?? {}; return Object.entries(notes).filter(([, one]) => !(one as { removed?: string }).removed).map(([one]) => one).join(''); };
const setRemoved = (page: Page, one: string, removed: boolean) => page.evaluate(async ([one, removed]) => (await fetch(`/prototypes/order/versions/${one}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ removed }) })).status, [one, removed] as const);
attempt('with only A left, the chat still says which was which', async (page) => {
	await letter(page, 'B').click(); await shows(page, 'B', 3); await button(page, /^Send 2/).click(); await button(page, 'B is now v4').waitFor(); const before = await page.locator('article').allInnerTexts();
	for (const one of ['B', 'C']) { await letter(page, one).click(); await past(page).click(); await page.getByRole('menuitem', { name: `Remove ${one}` }).click(); await page.waitForTimeout(500); }
	check((await page.locator('fieldset[aria-label="Version"]').count()) === 0, 'there is a switch with one left'); const after = await page.locator('article').allInnerTexts(); check(JSON.stringify(before) === JSON.stringify(after), `it said ${JSON.stringify(before)} and now ${JSON.stringify(after)}`);
	check(after.join().includes('2 comments on B v3') && after.join().includes('B is now v2') && after.join().includes('A is ready'), after.join()); await asks(page, 'Ask for a change…'); await ask(page, 'Change this'); await button(page, 'A is now v2').waitFor();
}, { kind: 'three' });
attempt('what waits on a removed version is set aside, the rest go on, and it goes on once that’s back', async (page, app) => {
	await ask(page, 'Very slowly change this. very slowly'); await button(page, 'Stop').waitFor(); await letter(page, 'B').click(); await shows(page, 'B', 3); await button(page, /^Send 2/).click(); await page.getByText('Waits its turn, for B.').waitFor();
	await letter(page, 'C').click(); await shows(page, 'C', 1); await ask(page, 'Make the map taller'); await page.getByText('Waits its turn, for C.').waitFor(); await letter(page, 'A').click(); await shows(page, 'A', 1); await ask(page, 'And round the corners');
	for (const one of ['B', 'C']) check((await setRemoved(page, one, true)) === 200, `${one} wasn’t removed`);
	await page.getByText('Set aside, as B was removed.').waitFor(); await page.getByText('Set aside, as C was removed.').waitFor(); await button(page, 'A is now v3').waitFor({ timeout: 25_000 }); await isDone(page); await page.waitForTimeout(600);
	const said = await chat(page); check(said.includes('Make the map taller') && !said.includes('is gone') && !said.includes('Not sent yet') && Object.keys(files(app)).join() === 'A/1,A/2,A/3,B/1,B/2,B/3,C/1', said);
	check((await setRemoved(page, 'C', false)) === 200, 'C isn’t back'); await button(page, 'C is now v2').waitFor({ timeout: 9000 }); check((await setRemoved(page, 'B', false)) === 200, 'B isn’t back'); await button(page, 'B is now v4').waitFor({ timeout: 9000 });
	check(kept(app, 'comments.json').filter((one: { version: string; answer?: object }) => one.version === 'B' && one.answer).length === 2, 'its comments weren’t answered');
}, { kind: 'three' });
attempt('set aside, it can be taken back, and its comments are there once the version is', async (page) => {
	await ask(page, 'Very slowly change this. very slowly'); await button(page, 'Stop').waitFor(); await letter(page, 'B').click(); await button(page, /^Send 2/).click(); await page.getByText('Waits its turn, for B.').waitFor(); await setRemoved(page, 'B', true);
	await page.getByText('Set aside, as B was removed.').waitFor(); await button(page, 'Take back').click(); await until(page, 'it’s gone', async () => !(await chat(page)).includes('Set aside')); await setRemoved(page, 'B', false); await letter(page, 'B').click(); await button(page, /^Send 2/).waitFor();
}, { kind: 'three' });
attempt('the last two, removed at once from two windows: one stays', async (page, app) => {
	await setRemoved(page, 'C', true); const how = await page.evaluate(async () => Promise.all(['A', 'B'].map(async (one) => (await fetch(`/prototypes/order/versions/${one}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{"removed":true}' })).status)));
	check(how.toSorted().join() === '200,409' && versionsNow(app).length === 1, `${how.join()}, left: ${versionsNow(app)}`);
}, { kind: 'three' });
attempt('the last place of the switch is each prototype’s own, and the menu says what has comments', async (page, app) => {
	cpSync(join(app.data, 'prototypes/order'), join(app.data, 'prototypes/other'), { recursive: true }); await page.setViewportSize({ width: 720, height: 800 }); await page.waitForTimeout(600);
	const more = button(page, /^More versions/); check((await more.getAttribute('aria-label'))?.startsWith('More versions, with comments'), String(await more.getAttribute('aria-label'))); check((await page.locator('.which .relative > [class*="bg-primary"], .which .relative > span').count()) >= 1, 'it has no dot');
	const first = (await names(page)).join(''); await more.click(); await page.getByRole('menuitem', { name: /^G/ }).first().click(); await shows(page, 'G', 1); check((await names(page)).join('').endsWith('G'), 'G has no place');
	await button(page, /^Prototype/).click(); const all = page.getByRole('menuitemradio'); const at = (await all.evaluateAll((ones) => ones.map((one) => one.getAttribute('aria-checked')))).lastIndexOf('false'); await all.nth(at).click(); await shows(page, 'A', 1); await page.waitForTimeout(400); check((await names(page)).join('') === first, `the other one says ${(await names(page)).join('')}, not ${first}`);
}, { kind: 'many' });
const closedSwitch = async (page: Page, app: Running, press: 'click' | 'tap') => {
	const go = (one: string) => letter(page, one)[press](); await page.waitForTimeout(1200); await app.stop(); await page.getByText(/App closed|The app is closed/).first().waitFor({ state: 'attached' }); await page.waitForTimeout(300);
	check((await past(page).getAttribute('aria-disabled')) === 'true', 'the history isn’t off');
	await go('A'); await shows(page, 'A', 1); check(page.url().includes('version=A'), page.url());
	const { x, y } = await middle(page, '#pay'); await (press === 'tap' ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)); await field(page).fill('Half of it'); await page.waitForTimeout(400); const were = await count(page);
	await page.keyboard.press('Escape').catch(() => undefined); await page.waitForTimeout(300);
	return { go, were };
};
attempt('with the app closed, the switch still goes, and one half written stays in sight', async (page, app) => {
	await page.waitForTimeout(1200); await app.stop(); await page.getByText('App closed').or(page.getByText('The app is closed')).first().waitFor({ state: 'attached' }); await page.waitForTimeout(300);
	check((await past(page).getAttribute('aria-disabled')) === 'true', 'the history isn’t off'); await button(page, 'Back to B v3').click(); await shows(page, 'B', 3);
	await letter(page, 'A').click(); await shows(page, 'A', 1); check(page.url().includes('version=A'), page.url());
	const { x, y } = await middle(page, '#pay'); await page.mouse.click(x, y); await field(page).fill('Half of it'); await page.waitForTimeout(400);
	await letter(page, 'C').click(); await shows(page, 'C', 1); await page.waitForTimeout(300); { const { x, y } = await middle(page, 'svg'); await page.mouse.click(x, y); await field(page).fill('Another'); await page.waitForTimeout(300); }
	await letter(page, 'A').click(); await shows(page, 'A', 1); await page.waitForTimeout(500); check((await count(page)) === '2', `A says ${await count(page)}`); await button(page, 'Go on writing: Half of it').waitFor();
	await letter(page, 'C').click(); await shows(page, 'C', 1); await button(page, 'Go on writing: Another').waitFor(); await letter(page, 'A').click(); await button(page, 'Go on writing: Half of it').click(); check((await field(page).inputValue()) === 'Half of it', 'the words went');
	const back = await app.again(); await page.getByText('Live').first().waitFor({ state: 'attached', timeout: 15_000 }); await page.waitForTimeout(1500); await field(page).or(button(page, 'Go on writing: Half of it')).first().waitFor(); await letter(page, 'B').click(); await shows(page, 'B', 3); await until(page, 'both are kept', () => ['Half of it', 'Another'].every((one) => JSON.stringify([kept(app, 'comments.json'), kept(app, 'unsent.json')]).includes(one))); await back.stop();
}, { kind: 'three', path: '/open/order?version=B&step=2' });
attempt('switched away from as it’s sent, a comment is kept once and hidden from nobody', async (page, app) => {
	const { x, y } = await middle(page, '#pay'); await page.mouse.click(x, y); await field(page).fill('Sent as I went'); await letter(page, 'B').click(); await shows(page, 'B', 3); await letter(page, 'A').click(); await shows(page, 'A', 1);
	await until(page, 'both on A', async () => (await count(page)) === '2'); await page.waitForTimeout(600); check((await pins(page).count()) === 2 && (await field(page).count()) === 0, `${await pins(page).count()} pins`); check(kept(app, 'comments.json').filter((one: { words: string }) => one.words === 'Sent as I went').length === 1, 'not once');
}, { kind: 'three' });
attempt('a change goes to the open version alone', async (page, app) => {
	const before = files(app); await letter(page, 'B').click(); await shows(page, 'B', 3);
	await ask(page, 'Make the prices bigger still'); await button(page, 'B is now v4').waitFor(); await shows(page, 'B', 4);
	const after = files(app); for (const [name, text] of Object.entries(before)) check(after[name] === text, `${name} changed`);
	check(Object.keys(after).filter((one) => !(one in before)).join() === 'B/4', Object.keys(after).join());
	await past(page).click(); const first = page.getByRole('menuitemradio').first(); check(/v4/.test(await first.innerText()) && /Make the prices bigger still/.test(await first.innerText()), await first.innerText());
	check(await first.getAttribute('aria-checked') === 'true', 'the newest is not checked');
	const texts = await page.getByRole('menuitemradio').allInnerTexts(); check(texts.length === 4 && /Big tiles/.test(texts[3] ?? ''), JSON.stringify(texts));
}, { kind: 'three' });
attempt('asks to two versions at once wait their turn, each for its own', async (page, app) => {
	await ask(page, 'Very slowly change this. very slowly'); await button(page, 'Stop').waitFor(); await letter(page, 'C').click(); await asks(page, 'Ask for a change to C…'); await ask(page, 'And this one');
	await page.getByText('Waits its turn, for C.').waitFor(); await button(page, 'A is now v2').waitFor({ timeout: 15_000 }); await button(page, 'C is now v2').waitFor({ timeout: 9000 }); await shows(page, 'C', 2);
	check(Object.keys(files(app)).join() === 'A/1,A/2,B/1,B/2,B/3,C/1,C/2', Object.keys(files(app)).join());
}, { kind: 'three' });
attempt('an older step, one press back, and a change from it', async (page, app) => {
	await letter(page, 'B').click(); await shows(page, 'B', 3); await past(page).click(); await row(page, /^v2/).click(); await shows(page, 'B', 2); await asks(page, 'Ask for a change to B v2…');
	await button(page, 'Back to B v3').click(); await shows(page, 'B', 3); check((await button(page, 'Back to B v3').count()) === 0, 'the way back stayed');
	check(await past(page).evaluate((one) => one === document.activeElement), 'the keyboard is lost');
	await past(page).click(); await row(page, /^v1/).click(); await shows(page, 'B', 1); await ask(page, 'Make the prices bigger from here'); await button(page, 'B is now v4, from v1').waitFor(); await shows(page, 'B', 4);
	check(!files(app)['B/4']?.includes('button{border-radius:22px}'), 'what came after v1 is in it'); const { asked = '' } = app.heard().at(-1) ?? {}; check(asked.includes('index.html is version B at v1 again'), asked);
}, { kind: 'three' });
attempt('the switch: the same place on the page both ways, the page as it was left, and no load', async (page) => {
	const y = () => page.evaluate(() => 0).then(async () => { const f = (await (await frame(page).elementHandle())?.contentFrame()); return f?.evaluate(() => { const main = document.querySelector('main'); return Math.round(main && main.scrollHeight > main.clientHeight ? main.scrollTop : (document.scrollingElement?.scrollTop ?? 0)); }) ?? -1; });
	await choice(page, /^Use/).click(); await page.waitForTimeout(500);
	let loads = 0; page.on('request', (one) => { if (/\/page\//.test(one.url())) loads++; });
	{ const { x, y } = await middle(page, '[aria-label="Add Cold brew"]'); await page.mouse.click(x, y); }
	const { x, y: at } = await middle(page, '[aria-label="Add Cold brew"]'); await page.mouse.move(x, at); await page.mouse.wheel(0, 260); await page.waitForTimeout(500);
	const was = await y(); check(was > 100, `it scrolled ${was} px`);
	const width = await frame(page).evaluate((one) => `${(one as HTMLElement).style.width} ${(one as HTMLElement).getBoundingClientRect().left}`);
	const took: number[] = [];
	const go = async (one: string, step: number) => { const from = Date.now(); await letter(page, one).click(); await shows(page, one, step); took.push(Date.now() - from); };
	await go('B', 3); await page.waitForTimeout(200); const b = await y(); check(Math.abs(b - was) < 3, `B is at ${b}, A was at ${was}`);
	check((await frame(page).evaluate((one) => `${(one as HTMLElement).style.width} ${(one as HTMLElement).getBoundingClientRect().left}`)) === width, 'the size or place changed');
	await go('C', 1); await page.waitForTimeout(200); const c = await y(); check(Math.abs(c - was) < 3, `C is at ${c}`);
	await go('A', 1); await page.waitForTimeout(200); check((await y()) === was, `A is back at ${await y()}, not ${was}`);
	check((await inside(page).locator('#count').innerText()) === '3 items', 'A lost what was pressed in it');
	check(loads === 0, `${loads} pages were loaded for the switch`); console.log(`   the switch took ${took.join(', ')} ms, with a poll of 100 ms`);
	await letter(page, 'B').click(); await shows(page, 'B', 3); await past(page).click(); await row(page, /^v2/).click(); await shows(page, 'B', 2); await page.waitForTimeout(200); check(Math.abs((await y()) - was) < 3, `v2 is at ${await y()}`);
}, { kind: 'three' });
attempt('by the keyboard: the arrows switch, the menu opens on what’s open', async (page) => {
	await letter(page, 'A').focus(); await page.keyboard.press('ArrowRight'); await shows(page, 'B', 3); await page.keyboard.press('ArrowRight'); await shows(page, 'C', 1); await page.keyboard.press('Home'); await shows(page, 'A', 1);
	check(await letter(page, 'A').evaluate((one) => one === document.activeElement), 'the keyboard left the switch');
	await page.keyboard.press('ArrowRight'); await shows(page, 'B', 3); await page.keyboard.press('Tab'); check(await past(page).evaluate((one) => one === document.activeElement), 'Tab doesn’t go on to the history');
	await page.keyboard.press('Enter'); await until(page, 'on v3', () => page.evaluate(() => document.activeElement?.textContent?.includes('v3'))); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await shows(page, 'B', 2);
	check(await past(page).evaluate((one) => one === document.activeElement), 'the keyboard is lost');
}, { kind: 'three' });
attempt('each keeps its own comments, with a dot, and the agent hears which version and step', async (page, app) => {
	check((await letter(page, 'A').getAttribute('aria-label')) === 'Version A, A plain list, 1 comment', String(await letter(page, 'A').getAttribute('aria-label')));
	check((await letter(page, 'C').getAttribute('aria-label')) === 'Version C, The map first', 'C has one'); check((await letter(page, 'C').locator('[class*="bg-primary"]').count()) === 0, 'C has a dot'); check((await letter(page, 'B').locator('[class*="bg-primary"]').count()) === 1, 'B has none');
	check((await count(page)) === '1', `A says ${await count(page)}`); await letter(page, 'C').click(); await shows(page, 'C', 1); await page.waitForTimeout(200); check((await pins(page).count()) === 0, 'C shows a pin');
	await comment(page, 'The map is too tall', 'svg'); await until(page, 'a dot on C', async () => (await letter(page, 'C').getAttribute('aria-label'))?.endsWith('1 comment'));
	await letter(page, 'B').click(); await shows(page, 'B', 3); await until(page, 'two on B', async () => (await count(page)) === '2'); await button(page, /^Send 2/).click(); await button(page, 'B is now v4').waitFor();
	const { asked = '' } = app.heard().at(-1) ?? {}; check(/"version": "B",\n\s+"step": "v3"/.test(asked) && /"version": "B",\n\s+"step": "v2"/.test(asked) && !asked.includes('too tall') && !asked.includes('in the bag'), asked);
	await page.locator('#comments').waitFor(); await letter(page, 'C').click(); await shows(page, 'C', 1); await until(page, 'its own is still to send', async () => (await button(page, /^Send 1/).count()) === 1);
	check(kept(app, 'comments.json').filter((one: { sent?: object }) => one.sent).length === 2, 'others were sent');
}, { kind: 'three' });
attempt('a version is removed, with Undo, and its letter is never another’s', async (page, app) => {
	await letter(page, 'C').click(); await shows(page, 'C', 1); await past(page).click(); await page.getByRole('menuitem', { name: 'Remove C' }).click();
	await page.getByText('C is removed').waitFor(); await shows(page, 'B', 3); check((await names(page)).join('') === 'AB', (await names(page)).join(''));
	await until(page, 'the chat can’t open it', async () => (await button(page, 'C is ready').getAttribute('aria-disabled')) === 'true');
	await button(page, 'Undo').click(); await shows(page, 'C', 1); check((await names(page)).join('') === 'ABC', 'it isn’t back');
	await past(page).click(); await page.getByRole('menuitem', { name: 'Remove C' }).click(); await shows(page, 'B', 3); await ask(page, 'Another version'); await shows(page, 'D', 1); check((await names(page)).join('') === 'ABD', (await names(page)).join(''));
	for (const one of ['D', 'B']) { await letter(page, one).click(); await past(page).click(); await page.getByRole('menuitem', { name: `Remove ${one}` }).click(); await page.waitForTimeout(500); }
	check((await page.locator('fieldset[aria-label="Version"]').count()) === 0, 'there is a switch with one left'); await past(page).click(); check((await page.getByRole('menuitem', { name: /Remove/ }).count()) === 0, 'the last one can be removed');
	check(Object.keys(files(app)).length === 6, 'pages were deleted');
}, { kind: 'three' });
attempt('one an agent is changing can’t be removed, and another window hears of what is', async (page, app) => {
	const other = await page.context().newPage(); await other.goto('/open/order?version=C'); await settled(other); await shows(other, 'C', 1);
	await ask(page, 'Slowly change this'); await button(page, 'Stop').waitFor(); await past(page).click(); const remove = page.getByRole('menuitem', { name: 'Remove A' }); check((await remove.getAttribute('aria-disabled')) === 'true' && (await remove.innerText()).includes('An agent is changing it'), await remove.innerText()); await page.keyboard.press('Escape');
	await letter(page, 'C').click(); await past(page).click(); await page.getByRole('menuitem', { name: 'Remove C' }).click(); await shows(other, 'B', 3); await isDone(page); void app;
}, { kind: 'three' });
attempt('more than fit: the rest in a menu, and one from there takes the last place', async (page) => {
	console.log(`   beside the chat at 1280 px: ${(await names(page)).join('')}`); await page.setViewportSize({ width: 720, height: 800 }); await page.waitForTimeout(300);
	const first = (await names(page)).join(''); console.log(`   beside the chat at 720 px: ${first}`); const more = button(page, /^More versions/);
	check(first.length < 7 && first.startsWith('AB'), first); await more.click(); const g = row(page, /^G/).or(page.getByRole('menuitem', { name: /^G/ })).first(); await g.click(); await shows(page, 'G', 1);
	const now = (await names(page)).join(''); check(now.endsWith('G') && now.length === first.length, now); await letter(page, 'A').click(); await shows(page, 'A', 1); check((await names(page)).join('') === now, 'G lost its place');
	await page.setViewportSize({ width: 1900, height: 900 }); await until(page, 'all seven', async () => (await names(page)).join('') === 'ABCDEFG');
}, { kind: 'many' });
attempt('one: the toolbar takes one row or two by its width alone, and nothing sticks out', async (page) => {
	const look = () => page.evaluate(() => { const tools = document.querySelector('.tools') as HTMLElement; const { left, right, height } = tools.getBoundingClientRect(); const out = [...tools.querySelectorAll('button, a')].filter((one) => { const at = one.getBoundingClientRect(); return at.width && (at.left < left - 1 || at.right > right + 1); }).map((one) => one.getAttribute('aria-label') ?? one.textContent); return { height: Math.round(height), out, wide: tools.scrollWidth - tools.clientWidth }; });
	const wrong: string[] = []; const seen: string[] = [];
	for (const width of [720, 760, 800, 840, 880, 920, 960, 1000, 1060, 1100, 1140, 1200, 1280, 1366, 1440, 1512, 1728, 1920]) {
		await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(220); const { height, out, wide } = await look(); seen.push(`${width}: ${height} px, ${(await names(page)).join('')}`);
		if (out.length || wide > 0) wrong.push(`${width}: ${out.join(', ')} ${wide}`); if (height > 90 || (height > 50 && height < 80)) wrong.push(`${width}: ${height} px tall`);
	}
	console.log(`   ${seen.join(' | ')}`); check(!wrong.length, wrong.join('; '));
}, { kind: 'one' });
attempt('three: the toolbar takes one row or two by its width alone, and nothing sticks out', async (page) => {
	const look = () => page.evaluate(() => { const tools = document.querySelector('.tools') as HTMLElement; const { left, right, height } = tools.getBoundingClientRect(); const out = [...tools.querySelectorAll('button, a')].filter((one) => { const at = one.getBoundingClientRect(); return at.width && (at.left < left - 1 || at.right > right + 1); }).map((one) => one.getAttribute('aria-label') ?? one.textContent); return { height: Math.round(height), out, wide: tools.scrollWidth - tools.clientWidth }; });
	const wrong: string[] = []; const seen: string[] = [];
	for (const width of [720, 760, 800, 840, 880, 920, 960, 1000, 1060, 1100, 1140, 1200, 1280, 1366, 1440, 1512, 1728, 1920]) {
		await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(220); const { height, out, wide } = await look(); seen.push(`${width}: ${height} px, ${(await names(page)).join('')}`);
		if (out.length || wide > 0) wrong.push(`${width}: ${out.join(', ')} ${wide}`); if (height > 90 || (height > 50 && height < 80)) wrong.push(`${width}: ${height} px tall`);
	}
	console.log(`   ${seen.join(' | ')}`); check(!wrong.length, wrong.join('; '));
}, { kind: 'three' });
attempt('the toolbar takes one row or two by its width alone, and nothing sticks out', async (page) => {
	const look = () => page.evaluate(() => { const tools = document.querySelector('.tools') as HTMLElement; const { left, right, height } = tools.getBoundingClientRect(); const out = [...tools.querySelectorAll('button, a')].filter((one) => { const at = one.getBoundingClientRect(); return at.width && (at.left < left - 1 || at.right > right + 1); }).map((one) => one.getAttribute('aria-label') ?? one.textContent); return { height: Math.round(height), out, wide: tools.scrollWidth - tools.clientWidth }; });
	const wrong: string[] = []; const seen: string[] = [];
	for (const width of [720, 760, 800, 840, 880, 920, 960, 1000, 1060, 1100, 1140, 1200, 1280, 1366, 1440, 1512, 1728, 1920]) {
		await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(220); const { height, out, wide } = await look(); seen.push(`${width}: ${height} px, ${(await names(page)).join('')}`);
		if (out.length || wide > 0) wrong.push(`${width}: ${out.join(', ')} ${wide}`); if (height > 90 || (height > 50 && height < 80)) wrong.push(`${width}: ${height} px tall`);
	}
	console.log(`   ${seen.join(' | ')}`); check(!wrong.length, wrong.join('; '));
}, { kind: 'many' });
attempt('many in the browser: the toolbar takes one row or two by its width alone, and nothing sticks out', async (page) => {
	const look = () => page.evaluate(() => { const tools = document.querySelector('.tools') as HTMLElement; const { left, right, height } = tools.getBoundingClientRect(); const out = [...tools.querySelectorAll('button, a')].filter((one) => { const at = one.getBoundingClientRect(); return at.width && (at.left < left - 1 || at.right > right + 1); }).map((one) => one.getAttribute('aria-label') ?? one.textContent); return { height: Math.round(height), out, wide: tools.scrollWidth - tools.clientWidth }; });
	const wrong: string[] = []; const seen: string[] = [];
	for (const width of [720, 760, 800, 840, 880, 920, 960, 1000, 1060, 1100, 1140, 1200, 1280, 1366, 1440, 1512, 1728, 1920]) {
		await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(220); const { height, out, wide } = await look(); seen.push(`${width}: ${height} px, ${(await names(page)).join('')}`);
		if (out.length || wide > 0) wrong.push(`${width}: ${out.join(', ')} ${wide}`); if (height > 90 || (height > 50 && height < 80)) wrong.push(`${width}: ${height} px tall`);
	}
	console.log(`   ${seen.join(' | ')}`); check(!wrong.length, wrong.join('; '));
}, { kind: 'many', path: '/open/order' });
attempt('three in the browser: the toolbar takes one row or two by its width alone, and nothing sticks out', async (page) => {
	const look = () => page.evaluate(() => { const tools = document.querySelector('.tools') as HTMLElement; const { left, right, height } = tools.getBoundingClientRect(); const out = [...tools.querySelectorAll('button, a')].filter((one) => { const at = one.getBoundingClientRect(); return at.width && (at.left < left - 1 || at.right > right + 1); }).map((one) => one.getAttribute('aria-label') ?? one.textContent); return { height: Math.round(height), out, wide: tools.scrollWidth - tools.clientWidth }; });
	const wrong: string[] = []; const seen: string[] = [];
	for (const width of [720, 760, 800, 840, 880, 920, 960, 1000, 1060, 1100, 1140, 1200, 1280, 1366, 1440, 1512, 1728, 1920]) {
		await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(220); const { height, out, wide } = await look(); seen.push(`${width}: ${height} px, ${(await names(page)).join('')}`);
		if (out.length || wide > 0) wrong.push(`${width}: ${out.join(', ')} ${wide}`); if (height > 90 || (height > 50 && height < 80)) wrong.push(`${width}: ${height} px tall`);
	}
	console.log(`   ${seen.join(' | ')}`); check(!wrong.length, wrong.join('; '));
}, { kind: 'three', path: '/open/order' });
attempt('one in the browser: the toolbar takes one row or two by its width alone, and nothing sticks out', async (page) => {
	const look = () => page.evaluate(() => { const tools = document.querySelector('.tools') as HTMLElement; const { left, right, height } = tools.getBoundingClientRect(); const out = [...tools.querySelectorAll('button, a')].filter((one) => { const at = one.getBoundingClientRect(); return at.width && (at.left < left - 1 || at.right > right + 1); }).map((one) => one.getAttribute('aria-label') ?? one.textContent); return { height: Math.round(height), out, wide: tools.scrollWidth - tools.clientWidth }; });
	const wrong: string[] = []; const seen: string[] = [];
	for (const width of [720, 760, 800, 840, 880, 920, 960, 1000, 1060, 1100, 1140, 1200, 1280, 1366, 1440, 1512, 1728, 1920]) {
		await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(220); const { height, out, wide } = await look(); seen.push(`${width}: ${height} px, ${(await names(page)).join('')}`);
		if (out.length || wide > 0) wrong.push(`${width}: ${out.join(', ')} ${wide}`); if (height > 90 || (height > 50 && height < 80)) wrong.push(`${width}: ${height} px tall`);
	}
	console.log(`   ${seen.join(' | ')}`); check(!wrong.length, wrong.join('; '));
}, { kind: 'one', path: '/open/order' });
attempt('the browser: an address says the version and the step, an old one still opens, and Live goes on', async (page) => {
	await shows(page, 'B', 2); await button(page, 'Back to B v3').click(); await shows(page, 'B', 3); check(page.url().endsWith('/open/order?version=B'), page.url());
	await letter(page, 'C').click(); await shows(page, 'C', 1); check(page.url().endsWith('?version=C'), page.url()); await page.reload(); await settled(page); await shows(page, 'C', 1);
	await page.goto('/open/order?version=1'); await settled(page); await shows(page, 'A', 1); check(/Riverside Coffee · A v1/.test(await page.title()), await page.title());
}, { kind: 'three', path: '/open/order?version=B&step=2' });
attempt('the app opens again on the version that was open', async (page, app) => {
	await letter(page, 'C').click(); await shows(page, 'C', 1); await page.waitForTimeout(200); await page.goto(app.link); await settled(page); await shows(page, 'C', 1);
	check((await page.getByRole('link', { name: 'Open in your browser' }).getAttribute('href')) === '/open/order?version=C', 'the link is to another');
}, { kind: 'three' });
attempt('a page out of sight can’t take the keyboard', async (page, app) => {
	const { writeFileSync } = await import('node:fs'); await message(page).focus();
	writeFileSync(join(app.data, 'prototypes/order/versions/C/2.html'), '<!doctype html><title>Focus</title><input id="one" autofocus><script>setInterval(() => document.getElementById("one").focus(), 50)</script>');
	await page.waitForTimeout(1500); check(await message(page).evaluate((one) => one === document.activeElement), `the keyboard is on ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 90))}`);
	await page.keyboard.type('Still here'); check((await message(page).inputValue()) === 'Still here', await message(page).inputValue());
}, { kind: 'three' });
attempt('a comment in the chat opens on its version', async (page) => {
	await letter(page, 'B').click(); await shows(page, 'B', 3); await button(page, /^Send 2/).click(); await button(page, 'B is now v4').waitFor(); await letter(page, 'A').click(); await shows(page, 'A', 1);
	await page.locator('article').last().getByRole('button', { name: /Make this wider/ }).click(); await shows(page, 'B', 2); await page.getByRole('region', { name: 'Comment', exact: true }).waitFor();
}, { kind: 'three' });
attempt('what the app before this one made: A, with its steps, comments, chat and picture', async (page, app) => {
	await shows(page, 'A', 3); check((await page.locator('fieldset[aria-label="Version"]').count()) === 0, 'there is a switch'); await asks(page, 'Ask for a change…');
	check(/v3$/.test((await past(page).innerText()).trim()), await past(page).innerText()); await until(page, 'both comments, and the one half written', async () => (await count(page)) === '3');
	await past(page).click(); const steps = await page.getByRole('menuitemradio').allInnerTexts(); check(steps.length === 3 && /v2[\s\S]*Make the prices bigger/.test(steps[1] ?? '') && /v3[\s\S]*Make the name green/.test(steps[0] ?? ''), JSON.stringify(steps)); await row(page, /^v2/).click(); await shows(page, 'A', 2); await button(page, 'Back to v3').click(); await shows(page, 'A', 3);
	const said = await chat(page); for (const one of ['v2 is ready', 'v3 is ready', '1 comment on v2', 'The name is green now.', 'It resets at 4 AM.']) check(said.includes(one), `the chat doesn’t say “${one}”: ${said}`);
	await button(page, /^Send 1/).click(); await button(page, 'v4 is ready').waitFor(); const heard = app.heard().at(-1); check(heard?.pictures === 1 && heard.asked.includes('"picture": 1'), `it went with ${heard?.pictures} pictures`);
	await ask(page, 'Another version with a map'); await shows(page, 'B', 1); await letter(page, 'A').click(); await shows(page, 'A', 4); check(Object.keys(files(app)).join() === 'A/1,A/2,A/3,A/4,B/1', Object.keys(files(app)).join());
}, { kind: 'old', size: 'wide' });

attempt('nine with the app closed: going to a far one keeps every one that was there', async (page, app) => {
	await until(page, 'all nine', async () => (await names(page)).join('') === 'ABCDEFGHI'); await page.waitForTimeout(2000); await app.stop(); await page.getByText('App closed').or(page.getByText('The app is closed')).first().waitFor({ state: 'attached' }); await page.waitForTimeout(400);
	for (const one of [...'HAGBFCEDAH']) { await letter(page, one).click(); await shows(page, one, one === 'B' ? 3 : 1); await page.waitForTimeout(250); }
	const back = await app.again(); await page.getByText('Live').first().waitFor({ state: 'attached', timeout: 15_000 }); await page.waitForTimeout(1500); await letter(page, 'I').click(); await shows(page, 'I', 1); await letter(page, 'A').click(); await shows(page, 'A', 1); await back.stop();
}, { kind: 'nine', path: '/open/order', more: { viewport: { width: 1900, height: 900 } } });

attempt('a history that is open stays open as an agent writes, and closes as its version goes', async (page) => {
	await ask(page, 'Very slowly change this. very slowly'); await button(page, 'Stop').waitFor(); await letter(page, 'B').click(); await shows(page, 'B', 3); await past(page).click(); await row(page, /^v2/).waitFor(); for (let at = 0; at < 20; at++) { await page.waitForTimeout(200); check(await row(page, /^v2/).isVisible(), `it closed after ${at * 200} ms`); }
	await setRemoved(page, 'B', true); await shows(page, 'A', 1); await until(page, 'it closed', async () => (await page.getByRole('menuitem').count()) === 0); await setRemoved(page, 'B', false);
}, { kind: 'three' });

group = 'touch';
for (const size of ['phone', 'small', 'tablet']) attempt(`by touch on a ${size}: the switch, the history, 44 px`, async (page) => {
	await page.waitForTimeout(400); const where = async (one: ReturnType<typeof past>) => { const box = await one.boundingBox(); check(box, 'it isn’t there'); return box; };
	const a = await where(letter(page, 'A')); const top = await where(past(page)); const tall = page.viewportSize()?.height ?? 0; console.log(`   ${size}: A at ${Math.round(a.x)}, ${Math.round(a.y)}, ${Math.round(a.width)}×${Math.round(a.height)}; history at ${Math.round(top.x)}, ${Math.round(top.y)}`);
	check(a.width >= 43.5, `A is ${a.width} px wide`); if (size !== 'tablet') { check(a.y > tall - 70, 'the switch isn’t at the foot'); check(top.y < 60, 'the history isn’t above'); }
	for (const one of ['A', 'B', 'C']) { const box = await where(letter(page, one)); check(box.x >= 0 && box.x + box.width <= (page.viewportSize()?.width ?? 0), `${one} is off the screen`); for (const y of [-21, 21]) check(await letter(page, one).evaluate((node, dy) => { const { left, top, width, height } = node.getBoundingClientRect(); const hit = document.elementFromPoint(left + width / 2, top + height / 2 + dy); return node.contains(hit); }, y), `${one} isn’t 44 px tall to a finger`); }
	await letter(page, 'B').tap(); await shows(page, 'B', 3); await past(page).tap(); await row(page, /^v2/).tap(); await shows(page, 'B', 2); await button(page, 'Back to B v3').tap(); await shows(page, 'B', 3);
	await past(page).tap(); await page.getByRole('menuitem', { name: 'Remove B' }).tap(); await page.getByText('B is removed').waitFor(); await button(page, 'Undo').tap(); await shows(page, 'B', 3);
	const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); check(wide <= 0, `the window scrolls ${wide} px sideways`);
}, { kind: 'three', path: '/open/order', size });
for (const size of ['phone', 'small']) attempt(`too many on a ${size}: the rest open above the foot`, async (page) => {
	const near = (await names(page)).join(''); const more = button(page, /^More versions/); console.log(`   ${size}: ${near} and ${(await more.innerText()).trim()}`); await more.tap(); const g = page.getByRole('menuitem', { name: /^G/ }).first(); await g.waitFor(); await page.waitForTimeout(300);
	const box = await g.boundingBox(); check(box && box.y > 0 && box.y + box.height <= (page.viewportSize()?.height ?? 0), `G is at ${JSON.stringify(box)}`); await g.tap(); await shows(page, 'G', 1); check((await names(page)).at(-1) === 'G', (await names(page)).join(''));
	const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); check(wide <= 0, `the window scrolls ${wide} px sideways`);
}, { kind: 'many', path: '/open/order', size });

for (const [size, width] of [['phone', 390], ['phone', 375], ['small', 360], ['small', 320]] as const) for (const kind of ['one', 'three', 'many'] as const) attempt(`${kind} at ${width} px: nothing in the foot sticks out, with 2 to send, 12, or an agent at work`, async (page, app) => {
	await page.setViewportSize({ width, height: 740 }); await page.waitForTimeout(300); const on = kind === 'one' ? 'A' : 'B';
	const look = () => page.evaluate(() => { const tools = document.querySelector('.tools') as HTMLElement; const ends = [...tools.querySelectorAll('button, [role="tab"], [role="status"]')].map((one) => one.getBoundingClientRect()).filter((at) => at.width); return { right: Math.round(Math.max(...ends.map((at) => at.right)) * 10) / 10, small: ends.filter((at) => at.width < 43.5).length, over: tools.scrollWidth - tools.clientWidth, all: innerWidth }; });
	const seen: string[] = []; const see = async (what: string) => { const { right, over, all, small } = await look(); seen.push(`${what}: ${(await names(page)).join('')}, ends at ${right} of ${all}`); check(right <= all && over <= 0, `${what}: it ends at ${right} of ${all}, ${over} px over`); void small; };
	const sends = async (many: string) => { const send = page.getByRole('button', { name: `Send ${many}`, exact: true }); check((await send.count()) === 1, `Send isn’t called “Send ${many}”`); const at = await send.evaluate((node) => { const { left, top, width, height } = node.getBoundingClientRect(); const x = left + width / 2; const y = top + height / 2; const hits = ([[-21, 0], [21, 0], [0, -21], [0, 21]] as const).filter(([dx, dy]) => node.contains(document.elementFromPoint(x + dx, y + dy))).length; return { width: Math.round(width * 10) / 10, height: Math.round(height * 10) / 10, hits, says: node.textContent?.trim() }; }); seen.push(`“${at.says}” ${at.width}×${at.height}`); check(at.hits === 4, `Send is ${at.width}×${at.height} to a finger`); };
	await button(page, /^Send/).waitFor(); await see('few'); await sends(kind === 'one' ? '1 comment' : '2 comments'); const all = kept(app, 'comments.json'); const [one] = all; writeFileSync(join(app.data, 'prototypes/order/comments.json'), JSON.stringify([...all, ...Array.from({ length: 12 }, (_, at) => ({ ...one, id: `comment-more-${at}`, version: on, step: 3 }))]));
	await button(page, /^Send 1[0-9]/).waitFor(); await see('twelve'); await sends(kind === 'one' ? '13 comments' : '14 comments'); await page.screenshot({ path: join(out, 'failed', `foot-${kind}-${width}.png`), clip: { x: 0, y: 740 - 70, width, height: 70 } }); await button(page, /^Send/).tap(); await page.getByText('On it').waitFor(); await see('at work'); console.log(`   ${kind}, ${width}: ${seen.join(' | ')}`);
}, { kind, path: kind === 'one' ? '/open/order' : '/open/order?version=B', size });
for (const width of [320, 360, 375, 390, 430]) for (const title of ['Riverside Coffee', 'Tea', 'An order page for Riverside Coffee on Mill Street']) attempt(`${width} px, “${title}”: no menu is cut off`, async (page, app) => {
	const whole = async (what: string) => { await page.waitForTimeout(350); const at = await page.locator('[data-tg-popover-surface]').evaluate((node) => { const { left, right } = node.getBoundingClientRect(); return { over: node.scrollWidth - node.clientWidth, left: Math.round(left), right: Math.round(right), all: innerWidth, lines: Math.max(0, ...[...node.querySelectorAll('[data-menu-item-caption]')].map((one) => Math.round(one.getBoundingClientRect().height / 16))), words: [...node.querySelectorAll('*')].filter((one) => one.scrollWidth > one.clientWidth + 1 && getComputedStyle(one).overflowX !== 'visible').map((one) => one.textContent?.trim()) }; }); console.log(`   ${width}, ${title.length}: ${what} from ${at.left} to ${at.right}`); check(at.over <= 0 && at.left >= 0 && at.right <= at.all && !at.words.length && at.lines <= 1, `${what}: ${JSON.stringify(at)}`); };
	for (const version of ['1.html', ...[...'BCDEFG'].map((one) => `${one}/1.html`), 'B/2.html', 'B/3.html']) { const file = join(app.data, 'prototypes/order/versions', version); writeFileSync(file, readFileSync(file, 'utf8').replace(/<title>[^<]*/, `<title>${title}`)); }
	await page.setViewportSize({ width, height: 740 }); await button(page, new RegExp(`^Prototype: ${title.slice(0, 20)}`)).waitFor(); await past(page).tap(); await row(page, /^v2/).waitFor(); await whole('the history'); await page.keyboard.press('Escape'); await page.waitForTimeout(250);
	await button(page, /^More versions/).tap(); await page.getByRole('menuitem').first().waitFor(); await whole('the versions'); await page.keyboard.press('Escape'); await page.waitForTimeout(250); await button(page, /^Prototype/).tap(); await page.getByRole('menuitemradio').first().waitFor(); await whole('the prototypes');
}, { kind: 'many', path: '/open/order?version=B', size: 'small' });
attempt('on a phone with the app closed, the switch still goes', async (page, app) => {
	const { go } = await closedSwitch(page, app, 'tap'); await go('C'); await shows(page, 'C', 1); await page.waitForTimeout(400); await go('B'); await shows(page, 'B', 3);
}, { kind: 'three', path: '/open/order?version=B', size: 'phone' });

group = 'several';
const grown = (page: string) => page.replace('</style>', `${bigger}</style>`);
/** Each of `made` is the step before it with the change in its own page, and every page there was is as it was. */
const areMade = (before: Record<string, string>, app: Running, ...made: string[]) => {
	const after = files(app); const extra = Object.keys(after).filter((one) => !(one in before)); check(extra.sort().join() === [...made].sort().join(), `made ${extra.join() || 'none'}, not ${made.join()}`);
	for (const [name, page] of Object.entries(before)) check(after[name] === page, `${name} isn’t as it was`);
	for (const one of made) { const [version = '', step] = one.split('/'); if (step === '1') continue; check(after[one] === grown(before[`${version}/${Number(step) - 1}`] ?? ''), `${one} isn’t ${version}’s own page with the change`); check(after[one]?.includes(`data-version="${version}"`), `${one} is another version’s page`); }
};
const says = async (page: Page, ...all: string[]) => { const said = (await chat(page)).replace(/\s+/g, ' '); for (const one of all) check(said.includes(one), `the chat doesn’t say “${one}”: ${said.slice(-500)}`); return said; };
const goTo = async (page: Page, one: string, step: number) => { await letter(page, one).click(); await shows(page, one, step); };
const began = (page: Page) => button(page, 'Stop').waitFor();
const remove = async (page: Page, one: string) => { await past(page).click(); await page.getByRole('menuitem', { name: `Remove ${one}` }).click(); await page.getByText(`${one} is removed`).waitFor(); };

attempt('in all three, asked on B: each gets its own next step', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Make the prices bigger in all three'); await began(page); await isDone(page);
	areMade(before, app, 'A/2', 'B/4', 'C/2'); await says(page, 'B is now v4', 'A is now v2', 'C is now v2', 'beside each drink in the list', 'under the map'); await shows(page, 'B', 4);
	const told = app.heard().map(({ asked }) => asked); check(told.length === 3, `${told.length} messages`); check(told[1]?.includes('They have B now: leave that page alone. Now change version A: A.html is its page') && told[2]?.includes('They have B and A now: leave those pages alone. Now change version C: C.html'), told.slice(1).join('\n'));
	await button(page, 'C is now v2').click(); await shows(page, 'C', 2); await past(page).click(); const steps = (await page.getByRole('menuitemradio').allInnerTexts()).map((one) => one.replace(/\s+/g, ' ')); check(steps.length === 2 && steps[0]?.includes('v2') && steps[0].includes('Make the prices bigger in all three'), steps.join(' | '));
});
attempt('in A and C, asked on B: B stays, and A opens as it’s ready', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Please slowly make the prices bigger in A and C'); await shows(page, 'A', 2); await until(page, 'changing C', async () => /(writing|changing) C, 2 of 2/.test(await chat(page))); await isDone(page);
	areMade(before, app, 'A/2', 'C/2'); const said = await says(page, 'A is now v2', 'C is now v2'); check(!said.includes('B is now v4'), 'it says B changed'); check(app.heard().length === 3, `${app.heard().length} messages`);
});
attempt('none named: the open one alone', async (page, app) => { const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Make the prices bigger'); await began(page); await isDone(page); areMade(before, app, 'B/4'); await says(page, 'B is now v4'); check(app.heard().length === 1, 'it was asked for more'); });
attempt('another one alone: C, asked on A', async (page, app) => { const before = files(app); await goTo(page, 'A', 1); await ask(page, 'Make the prices bigger in C alone'); await began(page); await isDone(page); areMade(before, app, 'C/2'); await says(page, 'C is now v2'); await shows(page, 'C', 2); });
attempt('stopped at C: B and A stay, C is said, and Ask again does C alone', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Please slowly make the prices bigger in all three'); await button(page, 'A is now v2').waitFor({ timeout: 15_000 }); await page.waitForTimeout(900); await button(page, 'Stop').click();
	await page.getByText('You stopped this. B and A stay. C wasn’t changed.').waitFor(); areMade(before, app, 'A/2', 'B/4');
	await button(page, 'Ask again').click(); await began(page); await isDone(page); areMade(before, app, 'A/2', 'B/4', 'C/2'); await says(page, 'C is now v2'); const last = app.heard().filter(({ asked }) => asked.includes('They asked this before')).at(-1)?.asked ?? ''; check(last.includes('cut short once it was done with B v4 and A v2.'), last || 'it wasn’t told');
});
attempt('a limit at C keeps B and A, and says which wasn’t changed', async (page, app) => { const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Make the prices bigger in all three, limit at C'); await page.getByText('C wasn’t changed.').first().waitFor({ timeout: 9000 }); areMade(before, app, 'A/2', 'B/4'); await says(page, 'You\'ve reached your limit', 'B and A stay. C wasn’t changed.'); });
attempt('C has nothing to change: it’s still v1, with why', async (page, app) => { const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Make the prices bigger in all three, C has none'); await began(page); await isDone(page); areMade(before, app, 'A/2', 'B/4'); await says(page, 'C is still v1 It opens on the map, with no prices to make bigger.'); await button(page, 'C is still v1').click(); await shows(page, 'C', 1); });
attempt('A has nothing to change, and C after it still changes', async (page, app) => { const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Make the prices bigger in all three, A has none'); await began(page); await isDone(page); areMade(before, app, 'B/4', 'C/2'); const said = await says(page, 'A is still v1', 'C is now v2'); check(said.indexOf('A is still') < said.indexOf('C is now'), 'out of order'); });
attempt('C removed while it waits: skipped, untouched, and back with Undo', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Please slowly make the prices bigger in all three'); await began(page); await goTo(page, 'C', 1); await remove(page, 'C'); await isDone(page); areMade(before, app, 'A/2', 'B/4'); await says(page, 'C was removed, so it wasn’t changed.', 'A is now v2');
	const undo = button(page, 'Undo'); if (await undo.count()) { await undo.click(); await until(page, 'C is back', async () => (await names(page)).join('') === 'ABC'); }
});
attempt('A removed while it waits: C after it still changes', async (page, app) => { const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Please slowly make the prices bigger in all three'); await began(page); await goTo(page, 'A', 1); await remove(page, 'A'); await isDone(page); areMade(before, app, 'B/4', 'C/2'); await says(page, 'A was removed, so it wasn’t changed.', 'C is now v2'); });
attempt('the one being changed can’t be removed, and one that’s done can', async (page) => {
	await goTo(page, 'B', 3); await ask(page, 'Very slowly, make the prices bigger in all three'); await button(page, 'B is now v4').waitFor({ timeout: 20_000 }); await past(page).click(); const its = page.getByRole('menuitem', { name: 'Remove B' }); check((await its.getAttribute('aria-disabled')) !== 'true', 'B can’t be removed once it’s done'); await page.keyboard.press('Escape');
	await goTo(page, 'A', 1); await past(page).click(); const on = page.getByRole('menuitem', { name: /^Remove A/ }); check((await on.getAttribute('aria-disabled')) === 'true', 'A can be removed as it’s changed'); await page.keyboard.press('Escape'); await button(page, 'Stop').click();
});
attempt('C was removed before it was asked: said, never made anew', async (page, app) => { await goTo(page, 'C', 1); await remove(page, 'C'); const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Make the prices bigger in A and C'); await began(page); await isDone(page); areMade(before, app, 'A/2'); await says(page, 'C was removed, so it wasn’t changed.'); });
attempt('killed as C is half written: B and A are there, C is as it was, and Ask again does it', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Please slowly make the prices bigger in all three'); await button(page, 'A is now v2').waitFor({ timeout: 15_000 }); await page.waitForTimeout(2400); await app.stop('SIGKILL'); areMade(before, app, 'A/2', 'B/4');
	const back = await app.again(); await page.goto(back.link); await settled(page); areMade(before, app, 'A/2', 'B/4'); await says(page, 'The app closed before this was done. B and A stay. C wasn’t changed.'); await button(page, 'Ask again').click(); await began(page); await isDone(page); areMade(before, app, 'A/2', 'B/4', 'C/2'); await back.stop();
});
attempt('a message queued on A goes on from the step this one gives it', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Please slowly make the prices bigger in all three'); await began(page); await goTo(page, 'A', 1); await ask(page, 'Round the corners'); await page.getByText('Waits its turn, for A.').waitFor(); await until(page, 'both are done', async () => (await button(page, 'A is now v3').count()) === 1, 250); await isDone(page);
	const after = files(app); check(after['A/2'] === grown(before['A/1'] ?? ''), 'A v2'); check(after['A/3']?.includes(bigger), 'A v3 lost the bigger prices'); const last = app.heard().at(-1)?.asked ?? ''; check(last.includes('index.html is version A at v2, as they see it now'), last);
});
attempt('all three, and a fourth with a map', async (page, app) => { const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Make the prices bigger in all three, and a fourth with a map'); await began(page); await isDone(page); areMade(before, app, 'A/2', 'B/4', 'C/2', 'D/1'); await says(page, 'B is now v4', 'A is now v2', 'C is now v2', 'D is ready'); check((await names(page)).join('') === 'ABCD', 'no D'); check(kept(app, 'versions.json').B.is === 'Big tiles', 'B lost its name'); });
attempt('everywhere, with nine', async (page, app) => { const before = files(app); await ask(page, 'Make the prices bigger everywhere'); await began(page); await isDone(page); areMade(before, app, 'A/2', 'B/4', ...[...'CDEFGHI'].map((one) => `${one}/2`)); }, { kind: 'nine' });
attempt('an older step of B open: B goes on from it, the others from their newest', async (page, app) => { const before = files(app); await goTo(page, 'B', 3); await past(page).click(); await row(page, /^v1/).click(); await shows(page, 'B', 1); await ask(page, 'Make the prices bigger in all three'); await began(page); await isDone(page); const after = files(app); check(after['B/4'] === grown(before['B/1'] ?? '') && after['A/2'] === grown(before['A/1'] ?? ''), 'not from those'); await says(page, 'B is now v4, from v1', 'A is now v2'); await shows(page, 'B', 4); });

group = 'phone';
const send = async (page: Page, words: string, on = '#pay') => { await page.waitForTimeout(400); const { x, y } = await middle(page, on); await page.touchscreen.tap(x, y); await field(page).fill(words); await page.keyboard.press('Enter'); await until(page, 'it’s added', async () => (await field(page).count()) === 0); await button(page, /^Send/).tap(); };
const notice = (page: Page) => page.locator('[role="status"]').filter({ has: page.getByRole('button', { name: 'Close', exact: true }) });
const fits = async (page: Page) => { const box = await notice(page).boundingBox(); const wide = page.viewportSize()?.width ?? 0; check(box && box.x >= 0 && box.x + box.width <= wide, `the notice is at ${JSON.stringify(box)} of ${wide}`); for (const one of await notice(page).getByRole('button').all()) { const at = await one.boundingBox(); check(at && at.x + at.width <= wide && (at.height >= 43.5 || (page.viewportSize()?.width ?? 0) > 900), `a button is ${JSON.stringify(at)}`); } };
for (const size of ['phone', 'small', 'tablet', 'desktop']) attempt(`a comment on B that names all three, from a ${size}`, async (page, app) => {
	const before = files(app); if (size === 'desktop') { await comment(page, 'Make the prices bigger in all three'); await button(page, /^Send/).click(); } else await send(page, 'Make the prices bigger in all three');
	await until(page, 'C v2', () => 'C/2' in files(app), 150); await letter(page, 'C').and(page.getByRole('tab', { name: /v2 is new/ })).waitFor(); await page.waitForTimeout(900); areMade(before, app, 'A/2', 'B/4', 'C/2'); check((await notice(page).count()) === 0, 'a notice');
	const mine = kept(app, 'comments.json').filter((one: { version: string; answer?: object }) => one.version === 'B'); check(mine.every((one: { answer?: { step?: number } }) => one.answer?.step === 4), JSON.stringify(mine)); check(!kept(app, 'comments.json').find((one: { id: string }) => one.id === 'comment-ann').sent, 'the comment on A went too');
	await page.screenshot({ path: join(out, 'failed', `notice-${size}.png`) }); await letter(page, 'A').click(); await shows(page, 'A', 2);
}, { kind: 'three', path: '/open/order?version=B', size, ...(size === 'desktop' && { size: 'desktop' }) });
attempt('a comment on B that names none: B alone, and no notice', async (page, app) => { const before = files(app); await send(page, 'Make the prices bigger'); await shows(page, 'B', 4); await page.waitForTimeout(1200); areMade2(before, app); check((await notice(page).count()) === 0, 'a notice'); }, { kind: 'three', path: '/open/order?version=B', size: 'phone' });
const areMade2 = (before: Record<string, string>, app: Running) => { const extra = Object.keys(files(app)).filter((one) => !(one in before)); check(extra.join() === 'B/4', extra.join()); };
attempt('on a phone, a limit at C is said', async (page, app) => { const before = files(app); await send(page, 'Make the prices bigger in all three, limit at C'); await notice(page).waitFor({ timeout: 15_000 }); areMade(before, app, 'A/2', 'B/4'); const said = (await notice(page).innerText()).replace(/\s+/g, ' '); check(said.includes('C wasn’t changed.') && said.includes("You've reached your limit") && said.includes('Comment there to ask again.'), said); await fits(page); }, { kind: 'three', path: '/open/order?version=B', size: 'phone' });
attempt('on a phone, one that had nothing to change says why', async (page) => { await send(page, 'Make the prices bigger in all three, C has none'); await notice(page).waitFor({ timeout: 15_000 }); const said = (await notice(page).innerText()).replace(/\s+/g, ' '); check(said.includes('C is still v1. It opens on the map, with no prices to make bigger.'), said); await fits(page); }, { kind: 'three', path: '/open/order?version=B', size: 'small' });
attempt('a comment on B for A and C: B stays, and the comment is answered', async (page, app) => { const before = files(app); await send(page, 'Make the prices bigger in A and C'); await until(page, 'C v2', () => 'C/2' in files(app), 150); await page.waitForTimeout(900); check((await notice(page).count()) === 0, 'a notice'); areMade(before, app, 'A/2', 'C/2'); check(kept(app, 'comments.json').filter((one: { version: string }) => one.version === 'B').every((one: { answer?: { step?: number } }) => one.answer && !one.answer.step), JSON.stringify(kept(app, 'comments.json'))); }, { kind: 'three', path: '/open/order?version=B', size: 'phone' });
attempt('stopped in the app as a phone’s message is at A: the phone hears it', async (page, app) => { await send(page, 'Please slowly make the prices bigger in all three'); await until(page, 'B v4', async () => 'B/4' in files(app), 150); check(await page.evaluate(async () => (await fetch('/chat/stop/order', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).ok), 'Stop was refused'); await notice(page).waitFor(); const said = (await notice(page).innerText()).replace(/\s+/g, ' '); check(!said.includes('B is now v4') && said.includes('A and C weren’t changed. It was stopped.'), said); }, { kind: 'three', path: '/open/order?version=B', size: 'phone' });
attempt('killed as a phone’s message is at C: said as it opens again', async (page, app) => { await send(page, 'Please slowly make the prices bigger in all three'); await until(page, 'A v2', async () => 'A/2' in files(app), 200); await page.waitForTimeout(900); await app.stop('SIGKILL'); const back = await app.again(); await page.goto(back.link); await page.goto('/open/order?version=B'); await notice(page).waitFor(); const said = (await notice(page).innerText()).replace(/\s+/g, ' '); check(said.includes('C wasn’t changed. The app closed before this was done.'), said); await back.stop(); }, { kind: 'three', path: '/open/order?version=B', size: 'phone' });

// What a message that was cut short, or left a version as it was, comes to.
group = 'again';
type Kept = { id: string; version: string; sent?: { in: string }; answer?: { says: string; step?: number } };
const onB = (app: Running): Kept[] => kept(app, 'comments.json').filter((one: Kept) => one.version === 'B');
const times = (said: string, one: string) => said.split(one).length - 1;
const isOver = (app: Running) => writeFileSync(`${app.data}.heard.over`, '');
const sendIn = async (page: Page, words: string) => { await goTo(page, 'B', 3); await comment(page, words); await button(page, /^Send 3/).click(); };
const flat = async (page: Page) => (await chat(page)).replace(/\s+/g, ' ');
const asksOf = (app: Running) => app.heard().map(({ asked }) => /Now change version ([A-Z]+)/.exec(asked)?.[1] ?? 'it');
attempt('1.1 comments alone, a limit at C twice: Ask again does C alone, from A, and the comment is answered once', async (page, app) => {
	const before = files(app); await sendIn(page, 'Make the prices bigger in all three, limit at C'); await page.getByText('B and A stay. C wasn’t changed.').waitFor({ timeout: 12_000 }); areMade(before, app, 'A/2', 'B/4');
	const first = onB(app); check(first.length === 3 && first.every((one) => one.sent && one.answer?.step === 4), JSON.stringify(first)); check(!(await flat(page)).includes('back on the prototype'), 'it says they’re back');
	await goTo(page, 'A', 2); await button(page, 'Ask again').click(); await until(page, 'it’s cut again', async () => times(await flat(page), "You've reached your limit") >= 1 && asksOf(app).filter((one) => one === 'C').length === 2 && (await button(page, 'Stop').count()) === 0, 120);
	areMade(before, app, 'A/2', 'B/4'); const told = app.heard().filter(({ asked }) => asked.includes('sent the comments below before')).at(-1)?.asked ?? ''; check(told.includes('done with B v4 and A v2. Leave those as they are now'), told); check(told.includes('the change to C') && told.includes('index.html is version B at v4') && !told.includes('"again"'), told);
	await says(page, 'C wasn’t changed.'); isOver(app); await button(page, 'Ask again').click(); await until(page, 'C v2', () => 'C/2' in files(app)); await isDone(page); areMade(before, app, 'A/2', 'B/4', 'C/2'); await button(page, 'C is now v2').waitFor(); check((await button(page, 'Ask again').count()) === 0, 'it can still be asked');
	check(JSON.stringify(onB(app).map(({ sent, answer }) => [sent, answer])) === JSON.stringify(first.map(({ sent, answer }) => [sent, answer])), JSON.stringify(onB(app)));
});
attempt('1.1 comments alone, stopped at C: Ask again does C, and its agent forgets its plan', async (page, app) => {
	const before = files(app); await sendIn(page, 'Please slowly make the prices bigger in all three, and it forgets its plan'); await button(page, 'A is now v2').waitFor({ timeout: 15_000 }); await page.waitForTimeout(900); await button(page, 'Stop').click(); await page.getByText('You stopped this. B and A stay. C wasn’t changed.').waitFor();
	await button(page, 'Ask again').click(); await began(page); await isDone(page); areMade(before, app, 'A/2', 'B/4', 'C/2'); await past(page).waitFor(); await goTo(page, 'C', 2); await past(page).click(); const steps = await page.getByRole('menuitemradio').allInnerTexts(); check(steps[0]?.includes('Show the total') || steps[0]?.includes('Make'), steps.join(' | '));
});
attempt('1.1 comments alone, killed at C: Ask again does C once it opens again', async (page, app) => {
	const before = files(app); await sendIn(page, 'Please slowly make the prices bigger in all three'); await until(page, 'A v2', () => 'A/2' in files(app), 200); await page.waitForTimeout(900); await app.stop('SIGKILL');
	const back = await app.again(); await page.goto(back.link); await settled(page); await says(page, 'B and A stay. C wasn’t changed.'); await button(page, 'Ask again').click(); await began(page); await isDone(page); areMade(before, app, 'A/2', 'B/4', 'C/2'); await back.stop();
});
attempt('1.1 the rest of it waits, is held as what’s ahead is stopped, outlives a restart, and is then sent', async (page, app) => {
	const before = files(app); await sendIn(page, 'Make the prices bigger in all three, limit at C'); await page.getByText('C wasn’t changed.').first().waitFor({ timeout: 12_000 }); isOver(app); await ask(page, 'Very slowly change this. very slowly'); await began(page); await button(page, 'Ask again').click(); await page.getByText(/^Waits its turn/).waitFor();
	await button(page, 'Stop').click(); await page.getByText(/^Not sent yet/).waitFor(); await app.stop('SIGKILL'); const back = await app.again(); await page.goto(back.link); await settled(page); await page.getByText(/^Not sent yet/).waitFor(); await button(page, 'Send now').click(); await until(page, 'C v2', () => 'C/2' in files(app)); await isDone(page); areMade(before, app, 'A/2', 'B/4', 'C/2'); await back.stop();
});
attempt('1.1 comments alone that nothing came of are still the person’s to send again', async (page, app) => {
	const before = files(app); await sendIn(page, 'Please slowly make the prices bigger in all three'); await began(page); await page.waitForTimeout(600); await button(page, 'Stop').click(); await page.getByText('Your comments are back on the prototype, to send again.').waitFor(); check((await button(page, 'Ask again').count()) === 0, 'it can be asked again too'); await button(page, /^Send 3/).waitFor(); areMade(before, app);
});
attempt('1.3 C open, with nothing in it to change: asked once, its reason said once, the rest go on', async (page, app) => {
	const before = files(app); await goTo(page, 'C', 1); await ask(page, 'Make the prices bigger in all three, C has none'); await began(page); await isDone(page); areMade(before, app, 'A/2', 'B/4'); const said = await says(page, 'C is still v1 It opens on the map, with no prices to make bigger.', 'A is now v2', 'B is now v4'); check(times(said, 'It opens on the map') === 1, said); check(asksOf(app).join() === 'it,A,B', asksOf(app).join());
});
attempt('1.4 an answer written once the last of them is done is read', async (page, app) => {
	await sendIn(page, 'Make the prices bigger in A and C, answers at the end'); await button(page, 'C is now v2').waitFor({ timeout: 12_000 }); await isDone(page); check(onB(app).every((one) => one.answer?.says === 'The prices are bigger in both.'), JSON.stringify(onB(app))); await says(page, 'The prices are bigger in both.'); await goTo(page, 'B', 3); await page.locator('#comments').getByText('The prices are bigger in both.').first().waitFor();
});
attempt('1.4 an answer put right at C replaces the one it had', async (page, app) => {
	await sendIn(page, 'Make the prices bigger in all three, C has none, puts its answer right'); await button(page, 'C is still v1').waitFor({ timeout: 12_000 }); await isDone(page); check(onB(app).every((one) => one.answer?.says === 'The prices are bigger, but there are none in C.' && one.answer.step === 4), JSON.stringify(onB(app))); await page.locator('#comments').getByText('there are none in C').first().waitFor();
});
attempt('1.5 A left as it was, then a limit at C: both are said, and Ask again does C alone', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Make the prices bigger in A and C, A has none, limit at C'); await page.getByText('C wasn’t changed.').first().waitFor({ timeout: 12_000 }); areMade(before, app); await says(page, 'A is still v1 It opens on the map', 'C wasn’t changed.');
	isOver(app); await button(page, 'Ask again').click(); await until(page, 'C v2', () => 'C/2' in files(app)); await isDone(page); areMade(before, app, 'C/2'); await says(page, 'A is still v1', 'C is now v2'); check(asksOf(app).join() === 'it,A,C,it,C', asksOf(app).join()); const told = app.heard().at(-2)?.asked ?? ''; check(told.includes('done with A v1. Leave that as it is now') && told.includes('the change to C'), told);
});
attempt('1.5 B changed and A left as it was, then a limit at C: Ask again does C alone', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Make the prices bigger in all three, A has none, limit at C'); await page.getByText('B stays. C wasn’t changed.').waitFor({ timeout: 12_000 }); isOver(app); await button(page, 'Ask again').click(); await until(page, 'C v2', () => 'C/2' in files(app)); await isDone(page); areMade(before, app, 'B/4', 'C/2'); check(asksOf(app).join() === 'it,A,C,it,C', asksOf(app).join());
});
attempt('1.7 a version there isn’t is never made', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Make the prices bigger in A and Z'); await began(page); await isDone(page); areMade(before, app, 'A/2'); check((await names(page)).join('') === 'ABC', (await names(page)).join('')); check(asksOf(app).join() === 'it,A', asksOf(app).join());
});
group = 'phone';
const apart = async (page: Page, what: string) => { await notice(page).waitFor({ timeout: 15_000 }); const list = page.locator('#comments'); await list.waitFor(); await page.waitForTimeout(400); const box = async (one: typeof list) => { const at = await one.boundingBox(); check(at, `${what}: it isn’t there`); return at; }; const a = await box(notice(page)); const held = page.locator('.sheet'); const b = await box((await held.count()) ? held : list); const isClear = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y; check(isClear, `${what}: the notice ${JSON.stringify(a)} is on the list ${JSON.stringify(b)}`); check(a.height >= 40 && a.width >= 200, `${what}: the notice is ${JSON.stringify(a)}`); console.log(`      ${what}: notice ${[a.x, a.y, a.width, a.height].map(Math.round)}, list ${[b.x, b.y, b.width, b.height].map(Math.round)}`); };
const touchy = { hasTouch: true, isMobile: true };
for (const [name, viewport] of Object.entries({ '640': { width: 640, height: 800 }, '744': { width: 744, height: 1133 }, '820': { width: 820, height: 1180 }, '1024': { width: 1024, height: 768 }, '1180': { width: 1180, height: 820 } })) attempt(`1.2 at ${name} by touch the notice and the list are apart, the prototype as a phone too`, async (page) => {
	await send(page, 'Make the prices bigger in all three, C has none', '#change'); await apart(page, name); await page.screenshot({ path: join(out, 'failed', `apart-${name}.png`) }); await page.locator('.size').getByRole('tab').first().tap(); await page.waitForTimeout(700); if (!(await page.locator('#comments').count())) await button(page, /comments/i).tap(); await apart(page, `${name}, as a phone`); await page.screenshot({ path: join(out, 'failed', `apart-${name}-phone.png`) });
}, { kind: 'three', path: '/open/order?version=B', size: 'tablet', more: { viewport, ...touchy } });
for (const size of ['phone', 'small']) attempt(`1.2 everywhere with nine, on a ${size}: the notice ends over the sheet, and scrolls to the last`, async (page) => {
	await send(page, 'Make the prices bigger everywhere, C has none, E has none, G has none'); await apart(page, size); await page.screenshot({ path: join(out, 'failed', `nine-${size}.png`) }); await notice(page).getByText('G is still v1.').scrollIntoViewIfNeeded(); check(await notice(page).evaluate((one) => one.scrollTop > 0 || one.scrollHeight <= one.clientHeight), 'it doesn’t scroll'); const close = notice(page).getByRole('button', { name: 'Close' }); const at = await close.boundingBox(); const its = await notice(page).boundingBox(); check(at && its && at.y >= its.y - 1 && at.y + at.height <= its.y + its.height + 1, 'its × scrolled away'); await close.tap(); await until(page, 'it closed', async () => (await notice(page).count()) === 0);
}, { kind: 'nine', path: '/open/order?version=B', size });
attempt('1.5 on a phone, A left as it was and a limit at C: both are said', async (page, app) => {
	await send(page, 'Make the prices bigger in A and C, A has none, limit at C'); await notice(page).waitFor({ timeout: 15_000 }); const said = (await notice(page).innerText()).replace(/\s+/g, ' '); check(said.includes('A is still v1. It opens on the map') && said.includes('C wasn’t changed.') && said.includes("You've reached your limit") && !said.includes('Nothing came of that'), said); check(onB(app).every((one) => one.sent && one.answer), JSON.stringify(onB(app)));
}, { kind: 'three', path: '/open/order?version=B', size: 'phone' });

// What a message that changed nothing says: which version was left and why, or else that nothing changed.
group = 'quiet';
const saysOnly = async (page: Page, name: string, ...all: string[]) => { await isDone(page); await page.waitForTimeout(400); const said = await says(page, ...all); await page.screenshot({ path: join(out, 'failed', `quiet-${name}.png`) }); check(!said.includes('Nothing changed'), `it says nothing changed too: ${said.slice(-300)}`); };
attempt('2.1 A alone, removed while it waits: that is all it says', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Please very slowly make the prices bigger in A alone'); await began(page); await goTo(page, 'A', 1); await remove(page, 'A'); await saysOnly(page, 'removed', 'A was removed, so it wasn’t changed.'); areMade(before, app);
});
attempt('2.1 A alone, left as it was without a word: that is all it says', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Make the prices bigger in A alone, A has none, without a word'); await button(page, 'A is still v1').waitFor({ timeout: 12_000 }); await saysOnly(page, 'same', 'A is still v1'); areMade(before, app);
});
attempt('2.1 C removed once it was cut short, then Ask again: that is all it says', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Make the prices bigger in B and C, limit at C'); await page.getByText('B stays. C wasn’t changed.').waitFor({ timeout: 12_000 }); await goTo(page, 'C', 1); await remove(page, 'C'); await button(page, 'Ask again').click(); await page.getByText('C was removed, so it wasn’t changed.').first().waitFor({ timeout: 12_000 }); await saysOnly(page, 'again', 'C was removed, so it wasn’t changed.'); areMade(before, app, 'B/4');
});
attempt('2.1 nothing made, nothing said: it says nothing changed', async (page, app) => {
	const before = files(app); await goTo(page, 'B', 3); await ask(page, 'Do nothing and end without a word'); await page.getByText('Nothing changed.').waitFor({ timeout: 12_000 }); await isDone(page); await page.screenshot({ path: join(out, 'failed', 'quiet-empty.png') }); areMade(before, app);
});

const only = process.env.GROUP; const wrong: string[] = [];
await all(tries.filter((one) => (!only || one.group === only) && (!process.env.ONLY || one.name.includes(process.env.ONLY))).map(({ name, kind = 'three', path = '/', size = 'desktop', more, does }, at) => async () => {
	const app = await run(kind, { code: process.env.CODE }); const problems: string[] = []; const from = Date.now();
	const page = await open(app, path, { ...widths[size], ...more });
	page.on('pageerror', (error) => problems.push(error.message)); page.on('console', (one) => one.type() === 'error' && !/ERR_|Failed to load|404|autofocusing|focus-without-user-activation/.test(one.text()) && problems.push(one.text().slice(0, 200)));
	try { await does(page, app); check(!problems.length, `on the page: ${[...new Set(problems)].join('; ')}`); console.log(`ok    ${name} (${Date.now() - from} ms)`); }
	catch (error) { wrong.push(name); console.log(`WRONG ${name}\n      ${(error as Error).message.split('\n').slice(0, 14).join('\n      ')}${problems.length ? `\n      on the page: ${problems.join('; ')}` : ''}`); await page.screenshot({ path: join(out, 'failed', `${only ?? 'all'}-${at}.png`) }).catch(() => undefined); }
	await page.context().close(); await app.stop();
}), isSafari ? 3 : 4);
console.log(wrong.length ? `\n${wrong.length} went wrong` : '\nAll as it should be'); process.exitCode = wrong.length ? 1 : 0; await quit();
