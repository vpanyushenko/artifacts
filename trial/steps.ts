// Each version's step in the switch, what's new of it, and what the history says, tried as someone would.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, button, files, frame, openB, isSafari, type Kind, letter, middle, open, out, quit, row, type Running, settled, widths } from './app.ts';
import { drawn, filled, reads, saw, tail } from './more.ts';
import { bigger, pageOf } from './pages.ts';

mkdirSync(join(out, 'failed'), { recursive: true });
type Try = { name: string; kind?: Kind; steps?: Record<string, number>; change?: (folder: string) => void; path?: string; size?: string; does: (page: Page, app: Running) => Promise<unknown> };
const tries: Try[] = [];
const attempt = (name: string, does: Try['does'], more: Omit<Try, 'name' | 'does'> = {}) => tries.push({ name, does, ...more });
function check(is: unknown, what: string): asserts is { if (!is) throw new Error(what); }
const until = async (page: Page, what: string, is: () => Promise<unknown> | unknown, times = 120) => { for (let at = 0; at < times; at++) { if (await Promise.resolve(is()).catch(() => false)) return; await page.waitForTimeout(100); } throw new Error(`Not so: ${what}`); };
const switches = (page: Page, as: string) => until(page, `the switch reads ${as}`, async () => (await reads(page)) === as).catch(async (error) => { throw new Error(`${error.message}, but ${await reads(page)}`); });
const past = (page: Page) => button(page, /^History/);
const isTouch = (page: Page) => page.evaluate(() => matchMedia('(pointer: coarse)').matches);
const press = async (page: Page, what: ReturnType<typeof past>) => ((await isTouch(page)) ? what.tap() : what.click());
const shows = (page: Page, version: string, step: number) => until(page, `${version} v${step} shows`, async () => ((await frame(page).getAttribute('title')) ?? '').endsWith(`version ${version}, v${step}`));
const name = (page: Page, one: string) => letter(page, one).getAttribute('aria-label');
const notice = (page: Page) => page.locator('[role="status"]').filter({ has: page.getByRole('button', { name: 'Close', exact: true }) });
const tell = async (page: Page, words: string) => { await page.waitForTimeout(400); const { x, y } = await middle(page, '#pay'); await ((await isTouch(page)) ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)); await page.getByRole('textbox', { name: 'Your comment' }).fill(words); await page.keyboard.press('Enter'); await page.waitForTimeout(400); await press(page, button(page, /^Send \d/)); };
const save = (app: Running, version: string, step: number) => writeFileSync(join(app.data, 'prototypes/order/versions', version === 'A' ? '' : version, `${step}.html`), pageOf(version, `${bigger}/* by hand ${step} */`));
const history = async (page: Page) => { await press(page, past(page)); await page.getByRole('menuitemradio').first().waitFor(); const all = await page.getByRole('menuitemradio').evaluateAll((ones) => ones.map((one) => ({ label: one.textContent?.trim().split(/\s/)[0], detail: one.querySelector<HTMLElement>('[data-menu-item-description]')?.innerText ?? '' }))); await page.keyboard.press('Escape'); return all; };
const boxes = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.tools [role="tab"], .tools button:not([role="tab"]), .tools a')].map((one) => { const { x, width } = one.getBoundingClientRect(); return `${Math.round(x * 10) / 10}+${Math.round(width * 10) / 10}`; }).join(' '));
const spoken = (page: Page) => page.locator('section[aria-label="Prototype"] > p.sr-only').innerText();

for (const size of ['small', 'tablet', 'desktop']) attempt(`all three changed from a ${size}: the switch says it, with no notice, and each is gray once it’s open`, async (page) => {
	check((await reads(page)) === 'A | B v3 | C', await reads(page));
	await tell(page, 'Make the prices bigger in all three'); await switches(page, 'A v2* | B v4 | C v2*'); await page.waitForTimeout(700); check((await notice(page).count()) === 0, 'there is a notice');
	check((await name(page, 'A')) === 'Version A, v2 is new, A plain list, 1 comment', String(await name(page, 'A'))); check((await name(page, 'B'))?.startsWith('Version B, v4, Big tiles'), String(await name(page, 'B')));
	check((await spoken(page)) === 'A is now v2, C is now v2', await spoken(page)); await page.screenshot({ path: join(out, 'failed', `steps-${size}.png`) });
	if (size === 'small') check((await tail(page, 'A')).weight !== (await tail(page, 'B')).weight, 'new and seen have one weight');
	await press(page, letter(page, 'A')); await shows(page, 'A', 2); await switches(page, 'A v2 | B v4 | C v2*'); check(!(await name(page, 'A'))?.includes('new'), String(await name(page, 'A')));
	await page.reload(); await settled(page); await switches(page, size === 'x' ? '' : 'A v2 | B v4 | C v2*'); await press(page, letter(page, 'C')); await switches(page, 'A v2 | B v4 | C v2'); check((await spoken(page)) === '', await spoken(page));
}, { path: '/open/order?version=B', size });
attempt('the app has it too, beside its chat', async (page) => {
	await letter(page, 'B').click(); await page.getByRole('textbox', { name: /^Message to/ }).fill('Make the prices bigger in all three'); await page.keyboard.press('Enter'); await switches(page, 'A v2* | B v4 | C v2*'); await button(page, 'C is now v2').click(); await switches(page, 'A v2* | B v4 | C v2');
});
attempt('each browser by itself: what’s open in one is still new in another', async (page, app) => {
	const phone = await open(app, '/open/order?version=A', widths.small ?? {}); await page.waitForTimeout(500);
	save(app, 'A', 2); save(app, 'B', 4); await switches(page, 'A v2* | B v4 | C'); await switches(phone, 'A v2 | B v4* | C'); await letter(page, 'A').click(); await switches(page, 'A v2 | B v4 | C'); await phone.waitForTimeout(500); await switches(phone, 'A v2 | B v4* | C'); await phone.context().close();
}, { path: '/open/order?version=B' });
attempt('two tabs of one browser: opened in one, gray in both', async (page, app) => {
	const other = await page.context().newPage(); await other.goto('/open/order?version=B'); await settled(other); await other.waitForTimeout(400); save(app, 'C', 2); await switches(page, 'A | B v3 | C v2*'); await switches(other, 'A | B v3 | C v2*'); await letter(other, 'C').click(); await switches(other, 'A | B v3 | C v2'); await switches(page, 'A | B v3 | C v2');
}, { path: '/open/order?version=A' });
attempt('with its storage shut off it still says what’s new', async (page, app) => {
	await page.addInitScript(() => { for (const what of ['getItem', 'setItem'] as const) Storage.prototype[what] = () => { throw new Error('denied'); }; }); await page.reload(); await settled(page); await page.waitForTimeout(400); save(app, 'C', 2); await switches(page, 'A | B v3 | C v2*'); await letter(page, 'C').click(); await switches(page, 'A | B v3 | C v2');
}, { path: '/open/order?version=B' });
attempt('one left as it was: the notice has that alone', async (page) => {
	await tell(page, 'Make the prices bigger in all three, C has none'); await notice(page).waitFor({ timeout: 15_000 }); const said = (await notice(page).innerText()).replace(/\s+/g, ' ').trim(); check(said === 'C is still v1. It opens on the map, with no prices to make bigger.', said); check((await reads(page)) === 'A v2* | B v4 | C', await reads(page)); await press(page, notice(page).getByRole('button', { name: 'Close' })); await until(page, 'it closed', async () => (await notice(page).count()) === 0);
}, { path: '/open/order?version=B', size: 'small' });
attempt('one cut short: the notice says which, and why', async (page) => {
	await tell(page, 'Make the prices bigger in all three, limit at C'); await notice(page).waitFor({ timeout: 15_000 }); const said = (await notice(page).innerText()).replace(/\s+/g, ' ').trim(); check(said.startsWith('C wasn’t changed. You\'ve reached your limit.') && said.endsWith('Comment there to ask again.'), said); check((await reads(page)) === 'A v2* | B v4 | C', await reads(page));
}, { path: '/open/order?version=B', size: 'small' });

for (const [size, path] of [['desktop', '/'], ['desktop', '/open/order'], ['small', '/open/order'], ['narrow', '/']] as const) attempt(`nothing moves as v1 becomes v2 and v3, ${size} ${path}`, async (page, app) => {
	await press(page, letter(page, 'B')); await page.waitForTimeout(600); const was = await boxes(page); save(app, 'A', 2); await switches(page, 'A v2* | B v3 | C'); check((await boxes(page)) === was, `it moved: ${was} to ${await boxes(page)}`); save(app, 'A', 3); await switches(page, 'A v3* | B v3 | C'); check((await boxes(page)) === was, `it moved: ${was} to ${await boxes(page)}`);
	await press(page, letter(page, 'A')); await switches(page, 'A v3 | B v3 | C'); await page.waitForTimeout(400); const seen = await boxes(page); console.log(`      ${size} ${path}: ${was === seen ? 'as it was' : `opened, ${was} to ${seen}`}`);
	for (let step = 4; step <= 10; step++) save(app, 'C', step); await switches(page, 'A v3 | B v3 | C v10*'); const widthsNow = await page.locator('fieldset[aria-label="Version"]').getByRole('tab').evaluateAll((ones) => ones.map((one) => one.getBoundingClientRect().width)); check(new Set(widthsNow).size === 1, widthsNow.join()); console.log(`      with v10: ${widthsNow.join('/')}`);
});
for (const [size, path] of [['desktop', '/'], ['desktop', '/open/order'], ['small', '/open/order']] as const) attempt(`the history says what was asked and done, ${size} ${path}`, async (page, app) => {
	await press(page, letter(page, 'B')); save(app, 'B', 4); await switches(page, 'A | B v4 | C'); const all = await history(page); const is = JSON.stringify(all);
	check(all.map((one) => one.label).join() === 'v4,v3,v2,v1', is); check(all[0]?.detail === '', is); check(all[1]?.detail === '“Round the corners more”\nEvery button is round now.', is); check(all[2]?.detail === '“Make the prices bigger”', is); check(all[3]?.detail === 'Big tiles\nThe drinks are big tiles you press, and the bag stays at the foot.', is);
}, { change: (folder) => { const file = join(folder, 'chat.json'); writeFileSync(file, readFileSync(file, 'utf8').replace('"The prices are bigger."', '')); } });
attempt('each gets its own line, and has it once the app is started again', async (page, app) => {
	await letter(page, 'B').click(); await page.getByRole('textbox', { name: /^Message to/ }).fill('Make the prices bigger in all three'); await page.keyboard.press('Enter'); await switches(page, 'A v2* | B v4 | C v2*');
	const look = async (one: Page) => { const all: string[] = []; for (const version of ['A', 'B', 'C']) { await letter(one, version).click(); await one.waitForTimeout(400); all.push((await history(one))[0]?.detail ?? ''); } return all.join('\n'); };
	const asked = '“Make the prices bigger in all three”'; const now = await look(page); check(now === [asked, 'The prices are bigger, beside each drink in the list.', asked, 'The prices are bigger, and still under each drink.', asked, 'The prices are bigger, under the map.'].join('\n'), now);
	await app.stop('SIGKILL'); const back = await app.again(); await page.goto(back.link); await settled(page); await page.waitForTimeout(600); const then = await look(page); check(then === now, then); await back.stop();
});
attempt('a comment’s step, a long ask, and one with marks: short, whole and as written', async (page, app) => {
	const box = page.getByRole('textbox', { name: /^Message to/ }); await letter(page, 'B').click(); await box.fill(`Make <b>this</b> & that wider, ${'and say how long the walk takes '.repeat(6)}`); await page.keyboard.press('Enter'); await switches(page, 'A | B v4 | C'); const [first] = await history(page); const [asked = '', did = ''] = first?.detail.split('\n') ?? [];
	check(asked.startsWith('“Make <b>this</b> & that wider') && asked.endsWith('…”') && asked.length <= 92, asked); check(did === 'It’s changed, and the rest of the page is as it was.', did);
	await tell(page, 'Round this too'); await switches(page, 'A | B v5 | C'); const [next] = await history(page); check(next?.detail.split('\n')[0] === '“Show the total on this button”, and 2 more', String(next?.detail)); void app;
});
attempt('an older step shows as what’s open, and v1 is said then', async (page, app) => {
	await letter(page, 'B').click(); await past(page).click(); await row(page, /^v2/).click(); await switches(page, 'A | B v2 | C'); await past(page).click(); await row(page, /^v1/).click(); await switches(page, 'A | B v1 | C'); check((await name(page, 'B'))?.startsWith('Version B, v1, Big tiles'), String(await name(page, 'B')));
	save(app, 'B', 4); await until(page, 'Back to v4', async () => (await button(page, 'Back to B v4').count()) === 1); check((await reads(page)) === 'A | B v1 | C', await reads(page)); await letter(page, 'A').click(); await switches(page, 'A | B v4* | C'); await letter(page, 'B').click(); await switches(page, 'A | B v4 | C'); await shows(page, 'B', 4);
});
attempt('by the keyboard: the arrows open the next, and the history gives the focus back', async (page, app) => {
	await letter(page, 'B').click(); await page.waitForTimeout(300); save(app, 'C', 2); await switches(page, 'A | B v3 | C v2*'); await letter(page, 'B').focus(); await page.keyboard.press('ArrowRight'); await switches(page, 'A | B v3 | C v2'); check(await letter(page, 'C').evaluate((node) => node === document.activeElement), 'the focus isn’t on C');
	await page.keyboard.press(isSafari ? 'Alt+Tab' : 'Tab'); check(await past(page).evaluate((node) => node === document.activeElement), 'the history isn’t next'); await page.keyboard.press('Enter'); await row(page, /^v2/).waitFor(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await switches(page, 'A | B v3 | C v1'); await button(page, 'Back to C v2').focus(); await page.keyboard.press('Enter'); await switches(page, 'A | B v3 | C v2'); check(await past(page).evaluate((node) => node === document.activeElement), 'the focus isn’t back');
});
for (const [size, path] of [['small', '/open/order']] as const) attempt(`more than fit, ${size}: the menu has their steps, and says there’s something new`, async (page, app) => {
	await press(page, letter(page, 'B')); await page.waitForTimeout(400); const more = button(page, /^More versions/); check((await more.getAttribute('aria-label'))?.startsWith('More versions, with comments'), String(await more.getAttribute('aria-label'))); save(app, 'G', 2); await until(page, 'it says new steps', async () => (await more.getAttribute('aria-label'))?.startsWith('More versions, with new steps and comments')); console.log(`      ${size}: ${await reads(page)}, ${await more.getAttribute('aria-label')}`);
	await press(page, more); const g = page.getByRole('menuitem', { name: /^G/ }).first(); await g.waitFor(); const said = (await g.innerText()).replace(/\s+/g, ' '); check(said === 'G v2 New One drink at a time', said); const chip = await g.locator('[data-menu-item-chip]').evaluate((node) => { const { color, boxShadow, fontSize } = getComputedStyle(node); return { color, boxShadow, fontSize }; }); console.log(`      ${JSON.stringify(chip)}`); await page.waitForTimeout(300); await page.screenshot({ path: join(out, 'failed', `menu-${size}.png`) });
	await press(page, g); await shows(page, 'G', 2); check((await reads(page)).endsWith('G v2'), await reads(page)); await until(page, 'nothing new is left', async () => !(await more.getAttribute('aria-label'))?.includes('new'));
}, { kind: 'many' });
attempt('one removed and brought back isn’t new again', async (page, app) => {
	const other = await open(app, '/open/order?version=A', widths.desktop ?? {}); await letter(other, 'C').waitFor(); await letter(page, 'C').click(); save(app, 'C', 2); await switches(page, 'A | B v3 | C v2'); await letter(other, 'C').click(); await switches(other, 'A | B v3 | C v2'); await letter(other, 'A').click();
	await past(page).click(); await page.getByRole('menuitem', { name: 'Remove C' }).click(); await switches(other, 'A | B v3'); await button(page, 'Undo').click(); await switches(page, 'A | B v3 | C v2'); await switches(other, 'A | B v3 | C v2'); await other.context().close();
});
attempt('with the app closed the switch still goes, and what’s new turns gray', async (page, app) => { save(app, 'C', 2); await switches(page, 'A | B v3 | C v2*'); await page.waitForTimeout(1500); await app.stop(); await page.waitForTimeout(2500); await letter(page, 'C').click(); await switches(page, 'A | B v3 | C v2'); await shows(page, 'C', 2); }, { path: '/open/order?version=B' });
attempt('with one version it’s v3, and there’s no switch', async (page) => { check(/v3$/.test((await past(page).innerText()).trim()) && (await past(page).getAttribute('aria-label')) === 'History: v3', await past(page).innerText()); check((await page.locator('fieldset[aria-label="Version"]').count()) === 0, 'there is a switch'); }, { kind: 'one' });
for (const [size, path, words] of [['desktop', '/open/order', 'History'], ['desktop', '/', ''], ['small', '/open/order', '']] as const) attempt(`the history button, ${size} ${path}: “${words}”`, async (page) => { await press(page, letter(page, 'B')); await page.waitForTimeout(400); check((await past(page).innerText()).trim() === words && (await past(page).getAttribute('aria-label')) === 'History of B', `“${await past(page).innerText()}”, ${await past(page).getAttribute('aria-label')}`); });
attempt('a prototype begun again with fewer steps: what comes next is new', async (page, app) => { await saw(page, { A: 9, B: 9, C: 9 }); await page.reload(); await settled(page); await switches(page, 'A | B v3 | C'); await page.waitForTimeout(400); save(app, 'C', 2); await switches(page, 'A | B v3 | C v2*'); }, { path: '/open/order?version=B' });
const twelveMore = (folder: string) => { const file = join(folder, 'comments.json'); const all = JSON.parse(readFileSync(file, 'utf8')); const one = all[0]; writeFileSync(file, JSON.stringify([...all, ...Array.from({ length: 12 }, (_, at) => ({ ...one, id: `comment-more-${at}` }))])); };
type Drawn = Awaited<ReturnType<typeof drawn>>; const says = (now: Drawn) => `${now.reads}${now.rest && ` ${now.rest}`} at ${now.each} px, sides ${now.side}, dot ${now.dot} off, “${now.send.replace(/\s+/g, ' ')}”`;
const wrongOf = (now: Drawn, height: number) => [now.height !== height && `${now.height} px tall`, now.over && 'something sticks out', now.meets && 'two controls meet', now.uneven && 'uneven places', now.dot < 0.5 && 'a dot is on a step', now.reads && !now.reads.includes('•') && 'no dot was found', now.side < 1.9 && 'a label is at its edge'].filter(Boolean).join(', ');
for (const kind of ['three', 'many'] as const) for (const most of [3, 12]) for (const at of ['small', 'desktop'] as const) attempt(`every narrow width, ${kind} at v${most}, ${at === 'small' ? 'by touch' : 'by mouse'}: nothing meets or sticks out, and no dot is on a step`, async (page) => {
	await press(page, letter(page, 'B')); await button(page, /^Send 1\d/).waitFor(); const bad: string[] = []; const said: string[] = [];
	for (let width = 320; width < 640; width += 10) {
		await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(60); const now = await drawn(page); const wrong = wrongOf(now, 56); if (wrong) bad.push(`${width}: ${wrong}: ${says(now)}`);
		if ([320, 360, 390, 430, 500, 600].includes(width)) said.push(`${width} ${says(now)}`);
	}
	console.log(`      ${kind} v${most} ${at}:\n        ${said.join('\n        ')}`); check(!bad.length, bad.slice(0, 6).join('\n'));
}, { kind, path: '/open/order', size: at, steps: { A: Math.min(most, 12), B: most, C: most === 12 ? 11 : 2 }, change: twelveMore });
for (const kind of ['one', 'three', 'many'] as const) for (const most of kind === 'one' ? [3] : [3, 12]) for (const wide of [720, 1280]) attempt(`every place of the divider, ${kind} at v${most}, a window of ${wide}: nothing meets or sticks out`, async (page) => {
	if (kind !== 'one') await openB(page); await button(page, /^Send 1\d/).waitFor(); const bad: string[] = []; const said: string[] = []; await page.setViewportSize({ width: wide, height: 800 });
	const divider = page.locator('hr[tabindex]'); await divider.focus(); await page.keyboard.press('End'); await page.waitForTimeout(400); await divider.focus(); await page.keyboard.press('End'); await page.waitForTimeout(300); let last = '';
	for (let at = 0; at < 45; at++) {
		await page.waitForTimeout(60); const now = await drawn(page); const wrong = wrongOf(now, now.two ? 85 : 48); if (wrong) bad.push(`${now.wide}: ${wrong}: ${says(now)}`);
		const as = `${now.reads} ${now.rest} ${now.send} ${now.two}`; if (as !== last) said.push(`${now.wide} ${now.two ? 'two rows' : 'one row'}, ${says(now)}`); last = as; if (at === 0) check(Math.abs(now.wide - 340) < 2, `the pane is ${now.wide}`); const was = now.wide;
		await page.keyboard.press('ArrowLeft'); if ((await drawn(page)).wide === was) break;
	}
	console.log(`      ${kind} v${most} in ${wide}:\n        ${said.join('\n        ')}`); check(!bad.length, bad.slice(0, 6).join('\n'));
}, { kind, size: 'narrow', steps: kind === 'one' ? undefined : { A: most, B: most, C: most === 12 ? 11 : 2 }, change: twelveMore });
for (const kind of ['one', 'three', 'many'] as const) for (const [path, at] of [['/', 'desktop'], ['/open/order', 'desktop'], ['/open/order', 'tablet']] as const) attempt(`every width from 640 to 1900, ${kind}${path === '/' ? ' beside the chat' : at === 'tablet' ? ' by touch' : ' in a browser'}: nothing wraps, meets or sticks out`, async (page) => {
	if (kind !== 'one') await openB(page); await button(page, /^Send 1\d/).waitFor(); const bad: string[] = []; const said: string[] = []; let last = '';
	for (let width = path === '/' ? 720 : 640; width <= 1900; width += 12) {
		if (at === 'tablet' && width > 1400) break; await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(width < 730 ? 300 : 45);
		const now = await page.evaluate(() => { const row = document.querySelector('.tools') as HTMLElement; const all = [...row.querySelectorAll('[role="tablist"], button:not([role="tab"]), a, p[role="status"]')].filter((one) => !one.closest('[data-tg-popover-surface]')).map((one) => one.getBoundingClientRect()).filter((at) => at.width); const meets = all.some((a, at) => all.some((b, other) => other > at && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5)); return { two: row.classList.contains('two'), height: row.offsetHeight, over: Math.max(...all.map((at) => at.right)) > innerWidth, meets, uneven: [...row.querySelectorAll('[role="tablist"]')].some((list) => new Set([...list.querySelectorAll('[role="tab"]')].map((tab) => Math.round(tab.getBoundingClientRect().width * 10))).size > 1), tools: Boolean(row.querySelector('fieldset[aria-label="Tool"] [role="tab"] span:not([aria-hidden])')?.textContent?.trim()), send: [...row.querySelectorAll('button')].find((one) => /^Send/.test(one.getAttribute('aria-label') ?? ''))?.innerText.trim(), past: [...row.querySelectorAll('button')].find((one) => /^History/.test(one.getAttribute('aria-label') ?? ''))?.innerText.trim() || 'icon' }; });
		if (now.height !== (now.two ? (at === 'tablet' ? 101 : 85) : at === 'tablet' ? 53 : 48) || now.over || now.meets || now.uneven) bad.push(`${width}: ${JSON.stringify(now)}`);
		const as = `${now.two ? 'two rows' : 'one row'}, tools ${now.tools ? 'named' : 'as icons'}, history ${now.past}, “${now.send}”`; if (as !== last) said.push(`${width} ${as}`); last = as;
	}
	console.log(`      ${kind} ${path}: ${said.join(' | ')}`); check(!bad.length, bad.slice(0, 5).join('\n'));
}, { kind, path, size: at, steps: kind === 'one' ? undefined : { A: 12, B: 12, C: 11 }, change: twelveMore });

const wrong: string[] = [];
attempt('list: going to another prototype, or to another version in the list, pops nothing, and a new step does', async (page, app) => {
	const order = join(app.data, 'prototypes/order'); const other = join(app.data, 'prototypes/other'); cpSync(order, other, { recursive: true }); for (const one of ['2.html', '3.html']) rmSync(join(other, 'versions', one)); await page.waitForTimeout(1200);
	await watchPops(page); await page.reload(); await settled(page); await popped(page, '', 'as it opens'); const names = async () => (await past(page).getAttribute('aria-label')) ?? ''; const first = await names();
	await button(page, /^Prototype/).click(); const all = page.getByRole('menuitemradio'); const at = (await all.evaluateAll((ones) => ones.map((one) => one.getAttribute('aria-checked')))).lastIndexOf('false'); await all.nth(at).click(); await until(page, 'the other one', async () => (await names()) !== first); console.log(`      ${first} to ${await names()}`); await popped(page, '', 'another prototype');
}, { kind: 'one' });
attempt('list: another version from the list pops nothing, and how many are new does', async (page, app) => {
	await watchPops(page); await page.reload(); await settled(page); await popped(page, '', 'as it opens'); await list(page).click(); await row(page, /^A/).click(); await shows(page, 'A', 2); await popped(page, '', 'B v12 to A v2'); save(app, 'D', 5); await until(page, 'D is new', async () => (await listSays(page))?.endsWith('D has a new step')); await popped(page, '1 new', 'a new step elsewhere'); save(app, 'A', 3); await until(page, 'A v3', async () => (await listSays(page))?.includes('A, v3')); await popped(page, 'v3', 'a new step of the open one');
	const arrows = await page.evaluate(() => [...document.querySelectorAll('.tools [data-button-menu-chevron] svg')].map((one) => getComputedStyle(one).color)); console.log(`      arrows ${arrows.join(' and ')}`); check(new Set(arrows).size === 1, arrows.join());
}, { kind: 'many', steps: { A: 2, B: 12, D: 4 }, path: '/open/order?version=B' });
attempt('list: History’s arrow is as gray with one version', async (page) => { const color = await page.evaluate(() => { const its = [...document.querySelectorAll('.tools button')].find((one) => /^History/.test(one.getAttribute('aria-label') ?? ''))!; return [...its.querySelectorAll('svg')].map((one) => getComputedStyle(one).color); }); console.log(`      ${color.join(' and ')}`); check(color.length === 2 && new Set(color).size === 1, color.join()); }, { kind: 'one' });
// The one button that lists the versions: more than three, or where three don't fit.
const list = (page: Page) => button(page, /^Version: /); const listSays = (page: Page) => list(page).getAttribute('aria-label');
const has = (page: Page) => page.evaluate(() => { const at = document.activeElement; return `${at?.getAttribute('role') ?? at?.tagName} ${at?.getAttribute('aria-label') ?? at?.textContent?.trim().replace(/\s+/g, ' ')}`; });
const wide = (page: Page) => page.locator('.tools').evaluate((row) => [...row.querySelectorAll('button:not([role="tab"]), [role="tablist"], a')].filter((one) => !one.closest('[data-tg-popover-surface]')).map((one) => { const { x, width } = one.getBoundingClientRect(); return `${Math.round(x * 10) / 10}+${Math.round(width * 10) / 10}`; }).slice(0, 4).join(' '));
const remove = (page: Page, one: string, removed = true) => page.evaluate(async ([letter, is]) => (await fetch(`/prototypes/order/versions/${letter}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ removed: is }) })).status, [one, removed] as const);
for (const [size, path] of [['desktop', '/open/order'], ['narrow', '/'], ['tablet', '/open/order'], ['desktop', '/']] as const) attempt(`list: seven are in one button, each with its step, what it is and its comments, ${size} at ${path}`, async (page) => {
	check((await page.locator('fieldset[aria-label="Version"]').count()) === 0, 'there is a switch'); check((await button(page, /^More versions/).count()) === 0, 'there is a menu of the rest'); console.log(`      ${await listSays(page)}`);
	await press(page, list(page)); await page.getByRole('menuitemradio').first().waitFor(); await page.waitForTimeout(300); const all = await page.getByRole('menuitemradio').evaluateAll((ones) => ones.map((one) => `${(one as HTMLElement).innerText.trim().replace(/\s+/g, ' ')}${one.querySelector('[data-badge]') ? ' •' : ''}${one.getAttribute('aria-checked') === 'true' ? ' (open)' : ''}`)); console.log(`      ${all.join(' / ')}`);
	check(all.length === 7 && all.filter((one) => one.includes('•')).length === 3 && all.filter((one) => one.includes('(open)')).length === 1, 'not all as they are'); await press(page, row(page, /^G/)); await shows(page, 'G', 1); await until(page, 'it says G', async () => (await listSays(page))?.startsWith('Version: G'));
}, { kind: 'many', steps: { A: 2, B: 12, D: 4 }, size, path });
attempt('list: by the keyboard, it opens by an arrow on the one that’s open, and has the focus back', async (page) => {
	await list(page).focus(); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(400); const first = await has(page); check(first.startsWith('menuitemradio B'), first); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(100); check((await has(page)).startsWith('menuitemradio C'), await has(page)); await page.keyboard.press('Enter'); await shows(page, 'C', 1); await page.waitForTimeout(400); check((await has(page)).startsWith('BUTTON Version: C'), await has(page));
	await page.keyboard.press('ArrowUp'); await page.waitForTimeout(400); check((await has(page)).startsWith('menuitemradio C'), await has(page)); await page.keyboard.press('Escape'); await page.waitForTimeout(400); check((await has(page)).startsWith('BUTTON Version: C'), await has(page)); await page.keyboard.press('Enter'); await page.waitForTimeout(400); check((await has(page)).startsWith('menuitemradio C'), await has(page));
}, { kind: 'many', path: '/open/order?version=B' });
attempt('list: a fourth comes while the switch has the focus, and goes again, and the focus stays', async (page, app) => {
	const other = await page.context().newPage(); await other.goto('/'); await settled(other); await letter(page, 'A').click(); await page.keyboard.press('ArrowRight'); await shows(page, 'B', 3); const was = await has(page); check(was.startsWith('tab Version B'), was);
	await other.getByRole('textbox', { name: /^Message to/ }).fill('Another version with photos'); await other.keyboard.press('Enter'); await list(page).waitFor({ timeout: 20_000 }); await page.waitForTimeout(700); const now = await has(page); console.log(`      ${was}\n      ${now}`); check(now.startsWith('BUTTON Version: B, v3'), now); await page.screenshot({ path: join(out, 'failed', 'list-came.png') });
	await page.keyboard.press('ArrowDown'); await page.waitForTimeout(400); check((await has(page)).startsWith('menuitemradio B'), await has(page)); check((await remove(other, 'D')) === 200, 'D stays'); await letter(page, 'B').waitFor(); await page.waitForTimeout(700); const back = await has(page); console.log(`      ${back}`); check(back.startsWith('tab Version B'), `with the list open: ${back}`); await page.keyboard.press('ArrowRight'); await shows(page, 'C', 1);
	check((await remove(other, 'D', false)) === 200, 'D is gone'); await list(page).waitFor(); await page.waitForTimeout(500); check((await has(page)).startsWith('BUTTON Version: C'), await has(page)); check((await remove(other, 'D')) === 200, 'D stays'); await letter(page, 'C').waitFor(); await page.waitForTimeout(500); check((await has(page)).startsWith('tab Version C'), await has(page)); void app;
}, { path: '/open/order' });
attempt('list: with the focus elsewhere, a fourth takes none of it', async (page, app) => {
	const box = page.getByRole('textbox', { name: /^Message to/ }); await letter(page, 'B').click(); await box.fill('Another version with photos'); await page.keyboard.press('Enter'); await box.pressSequentially('and then'); await list(page).waitFor({ timeout: 20_000 }); await page.waitForTimeout(500); check((await box.evaluate((node) => node === document.activeElement)) && (await box.inputValue()) === 'and then', `${await has(page)}, “${await box.inputValue()}”`); void app;
});
attempt('list: nothing beside it moves, whichever is open and as steps come, and it says which are new', async (page, app) => {
	await page.waitForTimeout(500); const was = await wide(page); console.log(`      ${was}`); const same = async (when: string) => { await page.waitForTimeout(400); const now = await wide(page); check(now === was, `${when}: ${was} to ${now}`); };
	if (/Mac/.test(process.env.KEEPS ?? '')) console.log('a Mac'); save(app, 'D', 5); await until(page, 'D is new', async () => (await listSays(page))?.endsWith('D has a new step')); check((await list(page).innerText()).includes('1 new'), await list(page).innerText()); await same('one is new'); save(app, 'A', 3); await until(page, 'two are new', async () => (await listSays(page))?.endsWith('A and D have new steps')); console.log(`      ${await listSays(page)}`); await same('two are new'); await list(page).click(); await page.waitForTimeout(400); await page.screenshot({ path: join(out, 'failed', 'list-new.png') });
	await row(page, /^A/).click(); await shows(page, 'A', 3); await until(page, 'one is new', async () => (await listSays(page))?.endsWith('D has a new step')); await same('A is open'); await list(page).click(); await row(page, /^C/).click(); await shows(page, 'C', 1); await same('C is open'); await list(page).click(); await row(page, /^D/).click(); await shows(page, 'D', 5); await until(page, 'none is new', async () => !(await listSays(page))?.includes('new')); await same('D is open');
}, { kind: 'many', steps: { A: 2, B: 12, D: 4 }, path: '/open/order?version=B' });
attempt('list: with the app closed, those not loaded say why', async (page, app) => {
	await page.waitForTimeout(800); await app.stop(); await page.waitForTimeout(2500); await list(page).click(); await page.waitForTimeout(400); const all = await page.getByRole('menuitemradio').evaluateAll((ones) => ones.map((one) => `${(one as HTMLElement).innerText.trim().replace(/\s+/g, ' ')}${one.getAttribute('aria-disabled') ? ' (off)' : ''}`)); console.log(`      ${all.join(' / ')}`);
}, { kind: 'many', path: '/open/order?version=B' });
attempt('list: with three it comes only where a second row can’t hold them', async (page) => {
	const said: string[] = []; let last = ''; const divider = page.locator('hr[tabindex]'); await divider.focus(); await page.keyboard.press('End'); await page.waitForTimeout(500);
	for (let at = 0; at < 40; at++) { const now = await page.evaluate(() => { const row = document.querySelector('.tools') as HTMLElement; return { width: row.clientWidth, is: row.querySelector('fieldset[aria-label="Version"]') ? 'side by side' : 'one button', two: row.classList.contains('two') ? 'two rows' : 'one row' }; }); const as = `${now.is}, ${now.two}`; if (as !== last) said.push(`${now.width} ${as}`); last = as; await divider.focus(); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(60); }
	console.log(`      ${said.join(' | ')}`); check(said.length === 3 && said[0]?.includes('one button, two rows') && said[1]?.includes('side by side, two rows') && said[2]?.includes('side by side, one row'), said.join(' | '));
}, { steps: { A: 12, B: 12, C: 11 } });
// What #17 changed: the chip, the outlined history, and nothing below 640.
const watchPops = (page: Page) => page.addInitScript(() => { const was = Element.prototype.animate; const pops: string[] = []; Object.assign(window, { pops }); Element.prototype.animate = function (...all) { const frames = JSON.stringify(all[0] ?? ''); if (frames.includes('scale(0.7)') && !this.closest('[aria-hidden="true"]')) pops.push(this.textContent?.trim() ?? ''); return was.apply(this, all); }; });
const pops = (page: Page) => page.evaluate(() => { const all = (window as unknown as { pops: string[] }).pops; return all.splice(0).join(','); });
const popped = async (page: Page, as: string, when: string) => { await page.waitForTimeout(350); const now = await pops(page); console.log(`      ${when}: ${now || 'none'}`); check(now === as, `${when}, popped “${now}”, not “${as}”`); };
const look = (page: Page) => past(page).evaluate((node) => { const { backgroundColor, boxShadow, borderRadius, height, color, fontWeight, paddingLeft } = getComputedStyle(node); return { backgroundColor, boxShadow, borderRadius, height, color, fontWeight, paddingLeft }; });
const layout = (page: Page) => page.evaluate(() => { const row = document.querySelector('.tools') as HTMLElement; const each = row.querySelector('fieldset[aria-label="Version"] [role="tab"]')?.getBoundingClientRect().width; return `${row.classList.contains('two') ? 'two rows' : 'one row'}, ${row.querySelectorAll('fieldset[aria-label="Version"] [role="tab"]').length} at ${each} px`; });
attempt('chips: they pop for a new step, the first too, and never on their own', async (page, app) => {
	await watchPops(page); await page.reload(); await settled(page); await popped(page, '', 'as it opens');
	save(app, 'A', 2); await switches(page, 'A v2* | B v3 | C'); await popped(page, 'v2', 'v1 to v2'); save(app, 'A', 3); await switches(page, 'A v3* | B v3 | C'); await popped(page, 'v3', 'v2 to v3');
	await letter(page, 'A').click(); await switches(page, 'A v3 | B v3 | C'); await popped(page, 'v3', 'opened, blue to gray');
	await page.setViewportSize({ width: 600, height: 800 }); await page.waitForTimeout(300); await page.setViewportSize({ width: 1280, height: 800 }); await popped(page, '', 'narrow and back');
	await page.emulateMedia({ reducedMotion: 'reduce' }); save(app, 'C', 2); await switches(page, 'A v3 | B v3 | C v2*'); await popped(page, '', 'with reduced motion');
}, { path: '/open/order?version=B' });
for (const kind of ['one', 'three'] as const) for (const [path, size] of [['/', 'desktop'], ['/open/order', 'desktop'], ['/open/order', 'tablet'], ['/', 'narrow']] as const) attempt(`chips: the history is one button at rest, under the pointer and open, ${kind} on a ${size} at ${path}`, async (page) => {
	const rest = await look(page); if (size !== 'tablet') await past(page).hover(); await page.waitForTimeout(500); const over = await look(page); await press(page, past(page)); await page.waitForTimeout(500); const open = await look(page); await page.mouse.move(2, 500); await page.waitForTimeout(400); const away = await look(page);
	console.log(`      ${JSON.stringify(rest)}\n      over ${over.backgroundColor}, open ${open.backgroundColor}, open and away ${away.backgroundColor}`);
	check(rest.height === (size === 'tablet' ? '44px' : '36px'), rest.height); check(/inset/.test(rest.boxShadow), `no ring: ${rest.boxShadow}`); for (const one of [over, open, away]) { check(one.boxShadow === rest.boxShadow, `its ring went from ${rest.boxShadow} to ${one.boxShadow}`); check(one.color === rest.color, `its words went from ${rest.color} to ${one.color}`); }
}, { kind, path, size });
attempt('chips: with an older step open, those that came since are blue in the history, and said as new', async (page, app) => {
	await past(page).click(); await row(page, /^v2/).click(); await page.waitForTimeout(500); save(app, 'B', 4); await page.waitForTimeout(1500); await past(page).click(); await page.waitForTimeout(400);
	const read = () => page.getByRole('menuitemradio').evaluateAll((ones) => ones.map((one) => { const its = one.querySelector('[data-menu-item-chip]') as HTMLElement; const { color, backgroundColor, fontSize, paddingLeft, borderRadius } = getComputedStyle(its); return `${its.textContent} ${color} on ${backgroundColor}, ${fontSize}, ${paddingLeft}, ${borderRadius}, ${its.offsetHeight} px, ${(one.querySelector('[data-menu-item-caption]')?.textContent ?? '').trim()}`; }));
	const now = await read(); console.log(`      ${now.join('\n      ')}`); await page.screenshot({ path: join(out, 'failed', 'history-new.png') }); check(now[0]?.includes('New') && now.slice(1).every((one) => !one.includes('New')), 'not v4 alone is new'); check((await page.getByRole('menuitemradio').first().evaluate((one) => one.textContent?.trim() ?? '')).startsWith('v4'), 'no v4 first');
	await row(page, /^v4/).click(); await page.waitForTimeout(500); await past(page).click(); await page.waitForTimeout(400); check((await read()).every((one) => !one.includes('New')), 'still new once open');
}, { path: '/open/order?version=B' });
for (const kind of ['one', 'three', 'many'] as const) attempt(`chips: below 640 it’s as it was, ${kind}`, async (page, app) => {
	const steps = kind === 'one' ? undefined : { A: 2, B: 12, C: 11 }; const was = await filled(kind, steps, { code: '../before' }); const bad: string[] = []; let same = 0;
	for (const isTouched of [true, false]) for (const width of [320, 360, 390, 430, 500, 639]) for (const colorScheme of ['light', 'dark'] as const) {
		const shots = await Promise.all([app, was].map(async (one) => { const its = await open(one, kind === 'one' ? '/open/order' : '/open/order?version=B', { viewport: { width, height: 740 }, colorScheme, reducedMotion: 'reduce', ...(isTouched && { hasTouch: true, isMobile: true }) }); await its.mouse.move(2, 400); await its.waitForTimeout(500); const shot = await its.screenshot(); await its.context().close(); return shot; }));
		if (shots[0]?.equals(shots[1] as Buffer)) same += 1; else { bad.push(`${width} ${isTouched ? 'touch' : 'mouse'} ${colorScheme}`); writeFileSync(join(out, 'failed', `${kind}-${width}-${isTouched}-now.png`), shots[0] as Buffer); writeFileSync(join(out, 'failed', `${kind}-${width}-${isTouched}-was.png`), shots[1] as Buffer); }
	}
	await was.stop(); console.log(`      ${kind}: ${same} pictures the same to the byte`); check(!bad.length, `differ: ${bad.join(', ')}`); void page;
}, { kind, steps: kind === 'one' ? undefined : { A: 2, B: 12, C: 11 }, path: '/open/order', size: 'small' });
for (const kind of ['three'] as const) attempt(`chips: a window drawn over 640 and back changes once each way, ${kind}`, async (page) => {
	const said: string[] = []; let last = ''; let turns = 0;
	for (const width of [...Array.from({ length: 41 }, (_, at) => 660 - at), ...Array.from({ length: 41 }, (_, at) => 620 + at)]) { await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(60); const now = `${(await page.locator('fieldset[aria-label="Version"] span.flex > div').count()) ? 'chips' : 'as it was'}`; if (now !== last) { said.push(`${width} ${now}`); turns += 1; } last = now; }
	console.log(`      ${said.join(', ')}`); check(turns === 3, `it changed ${turns - 1} times`);
}, { kind, path: '/open/order' });
for (const wide of [1280, 1360, 1440]) attempt(`chips: what v9 to v10 moves in a window of ${wide}`, async (page, app) => {
	await page.setViewportSize({ width: wide, height: 800 }); await page.waitForTimeout(500); const said = [`v3: ${await layout(page)}`];
	for (let step = 4; step <= 9; step++) save(app, 'B', step); await page.waitForTimeout(1500); said.push(`v9: ${await layout(page)}`); save(app, 'B', 10); await page.waitForTimeout(1200); said.push(`v10: ${await layout(page)}`); for (let step = 11; step <= 100; step++) save(app, 'B', step); await page.waitForTimeout(2500); said.push(`v100: ${await layout(page)}`);
	console.log(`      ${wide}: ${said.join('; ')}`);
});
await all(tries.filter((one) => new RegExp(process.env.ONLY ?? '').test(one.name)).map(({ name, kind = 'three', steps, change, path = '/', size = 'desktop', does }, at) => async () => {
	const its = /, (desktop|small|narrow) (\/\S*?)(:|$)/.exec(name); const [, where = size, link = path] = its ?? (/more than fit, (small|narrow)/.exec(name) ? [0, name.includes('small') ? 'small' : 'narrow', name.includes('small') ? '/open/order' : '/'] : []) as string[];
	const app = await filled(kind, steps, { change, code: process.env.SIDE === 'before' ? '../before' : undefined }); const problems: string[] = []; const from = Date.now(); const page = await open(app, link, widths[where] ?? {});
	page.on('pageerror', (error) => problems.push(error.message)); page.on('console', (one) => one.type() === 'error' && !/ERR_|Failed to load|404|autofocusing|focus-without-user-activation/.test(one.text()) && problems.push(one.text().slice(0, 200)));
	try { await does(page, app); check(!problems.length, `on the page: ${[...new Set(problems)].join('; ')}`); console.log(`ok    ${name} (${Date.now() - from} ms)`); }
	catch (error) { wrong.push(name); console.log(`WRONG ${name}\n      ${(error as Error).message.split('\n').slice(0, 12).join('\n      ')}${problems.length ? `\n      on the page: ${problems.join('; ')}` : ''}`); await page.screenshot({ path: join(out, 'failed', `try-${at}.png`) }).catch(() => undefined); }
	await page.context().close(); await app.stop();
}), isSafari ? 3 : 5);
void files; console.log(wrong.length ? `\n${wrong.length} went wrong` : '\nAll as it should be'); process.exitCode = wrong.length ? 1 : 0; await quit();
