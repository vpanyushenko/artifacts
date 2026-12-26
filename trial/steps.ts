// Each version's step in the switch, what's new of it, and what the history says, tried as someone would.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, button, files, frame, isSafari, type Kind, letter, middle, open, out, quit, row, type Running, settled, widths } from './app.ts';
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
	check((await tail(page, 'A')).weight !== (await tail(page, 'B')).weight, 'new and seen have one weight');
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
for (const [size, path] of [['small', '/open/order'], ['narrow', '/']] as const) attempt(`more than fit, ${size}: the menu has their steps, and says there’s something new`, async (page, app) => {
	await press(page, letter(page, 'B')); await page.waitForTimeout(400); const more = button(page, /^More versions/); check((await more.getAttribute('aria-label'))?.startsWith('More versions, with comments'), String(await more.getAttribute('aria-label'))); save(app, 'G', 2); await until(page, 'it says new steps', async () => (await more.getAttribute('aria-label'))?.startsWith('More versions, with new steps and comments')); console.log(`      ${size}: ${await reads(page)}, ${await more.getAttribute('aria-label')}`);
	await press(page, more); const g = page.getByRole('menuitem', { name: /^G/ }).first(); await g.waitFor(); const said = (await g.innerText()).replace(/\s+/g, ' '); check(said === 'G v2 New One drink at a time', said); const chip = await g.locator('[data-menu-item-chip]').evaluate((node) => { const { color, boxShadow, fontSize } = getComputedStyle(node); return { color, boxShadow, fontSize }; }); console.log(`      ${JSON.stringify(chip)}`); await page.waitForTimeout(300); await page.screenshot({ path: join(out, 'failed', `menu-${size}.png`) });
	await press(page, g); await shows(page, 'G', 2); check((await reads(page)).endsWith('G v2'), await reads(page)); await until(page, 'nothing new is left', async () => !(await more.getAttribute('aria-label'))?.includes('new'));
}, { kind: 'many' });
attempt('one removed and brought back isn’t new again', async (page, app) => {
	const other = await open(app, '/open/order?version=A', widths.desktop ?? {}); await letter(other, 'C').waitFor(); await letter(page, 'C').click(); save(app, 'C', 2); await switches(page, 'A | B v3 | C v2'); await letter(other, 'C').click(); await switches(other, 'A | B v3 | C v2'); await letter(other, 'A').click();
	await past(page).click(); await page.getByRole('menuitem', { name: 'Remove C' }).click(); await switches(other, 'A | B v3'); await button(page, 'Undo').click(); await switches(page, 'A | B v3 | C v2'); await switches(other, 'A | B v3 | C v2'); await other.context().close();
});
attempt('another version: its first step is nothing new', async (page) => { await letter(page, 'B').click(); await page.getByRole('textbox', { name: /^Message to/ }).fill('Another version with photos'); await page.keyboard.press('Enter'); await until(page, 'D', async () => (await reads(page)).startsWith('A | B v3 | C | D')); check(!(await reads(page)).includes('*'), await reads(page)); });
attempt('with the app closed the switch still goes, and what’s new turns gray', async (page, app) => { save(app, 'C', 2); await switches(page, 'A | B v3 | C v2*'); await page.waitForTimeout(1500); await app.stop(); await page.waitForTimeout(2500); await letter(page, 'C').click(); await switches(page, 'A | B v3 | C v2'); await shows(page, 'C', 2); }, { path: '/open/order?version=B' });
attempt('with one version it’s v3, and there’s no switch', async (page) => { check((await past(page).innerText()).trim() === 'v3' && (await past(page).getAttribute('aria-label')) === 'History: v3', await past(page).innerText()); check((await page.locator('fieldset[aria-label="Version"]').count()) === 0, 'there is a switch'); }, { kind: 'one' });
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
	if (kind !== 'one') await letter(page, 'B').click(); await button(page, /^Send 1\d/).waitFor(); const bad: string[] = []; const said: string[] = []; await page.setViewportSize({ width: wide, height: 800 });
	const divider = page.locator('hr[tabindex]'); await divider.focus(); await page.keyboard.press('End'); let last = '';
	for (let at = 0; at < 45; at++) {
		await page.waitForTimeout(60); const now = await drawn(page); const wrong = wrongOf(now, now.two ? 85 : 48); if (wrong) bad.push(`${now.wide}: ${wrong}: ${says(now)}`);
		const as = `${now.reads} ${now.rest} ${now.send} ${now.two}`; if (as !== last) said.push(`${now.wide} ${now.two ? 'two rows' : 'one row'}, ${says(now)}`); last = as; if (at === 0) check(Math.abs(now.wide - 340) < 2, `the pane is ${now.wide}`); const was = now.wide;
		await page.keyboard.press('ArrowLeft'); if ((await drawn(page)).wide === was) break;
	}
	console.log(`      ${kind} v${most} in ${wide}:\n        ${said.join('\n        ')}`); check(!bad.length, bad.slice(0, 6).join('\n'));
}, { kind, size: 'narrow', steps: kind === 'one' ? undefined : { A: most, B: most, C: most === 12 ? 11 : 2 }, change: twelveMore });
for (const kind of ['one', 'three', 'many'] as const) for (const [path, at] of [['/', 'desktop'], ['/open/order', 'desktop'], ['/open/order', 'tablet']] as const) attempt(`every width from 640 to 1900, ${kind}${path === '/' ? ' beside the chat' : at === 'tablet' ? ' by touch' : ' in a browser'}: nothing wraps, meets or sticks out`, async (page) => {
	if (kind !== 'one') await letter(page, 'B').click(); await button(page, /^Send 1\d/).waitFor(); const bad: string[] = []; const said: string[] = []; let last = '';
	for (let width = path === '/' ? 720 : 640; width <= 1900; width += 12) {
		if (at === 'tablet' && width > 1400) break; await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(width < 730 ? 300 : 45);
		const now = await page.evaluate(() => { const row = document.querySelector('.tools') as HTMLElement; const all = [...row.querySelectorAll('[role="tablist"], button:not([role="tab"]), a, p[role="status"]')].filter((one) => !one.closest('[data-tg-popover-surface]')).map((one) => one.getBoundingClientRect()).filter((at) => at.width); const meets = all.some((a, at) => all.some((b, other) => other > at && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5)); return { two: row.classList.contains('two'), height: row.offsetHeight, over: Math.max(...all.map((at) => at.right)) > innerWidth, meets, uneven: [...row.querySelectorAll('[role="tablist"]')].some((list) => new Set([...list.querySelectorAll('[role="tab"]')].map((tab) => Math.round(tab.getBoundingClientRect().width * 10))).size > 1), tools: Boolean(row.querySelector('fieldset[aria-label="Tool"] [role="tab"] span:not([aria-hidden])')?.textContent?.trim()), send: [...row.querySelectorAll('button')].find((one) => /^Send/.test(one.getAttribute('aria-label') ?? ''))?.innerText.trim(), past: [...row.querySelectorAll('button')].find((one) => /^History/.test(one.getAttribute('aria-label') ?? ''))?.innerText.trim() || 'icon' }; });
		if (now.height !== (now.two ? (at === 'tablet' ? 101 : 85) : at === 'tablet' ? 53 : 48) || now.over || now.meets || now.uneven) bad.push(`${width}: ${JSON.stringify(now)}`);
		const as = `${now.two ? 'two rows' : 'one row'}, tools ${now.tools ? 'named' : 'as icons'}, history ${now.past}, “${now.send}”`; if (as !== last) said.push(`${width} ${as}`); last = as;
	}
	console.log(`      ${kind} ${path}: ${said.join(' | ')}`); check(!bad.length, bad.slice(0, 5).join('\n'));
}, { kind, path, size: at, change: twelveMore });

const wrong: string[] = [];
await all(tries.filter((one) => new RegExp(process.env.ONLY ?? '').test(one.name)).map(({ name, kind = 'three', steps, change, path = '/', size = 'desktop', does }, at) => async () => {
	const its = /, (desktop|small|narrow) (\/\S*?)(:|$)/.exec(name); const [, where = size, link = path] = its ?? (/more than fit, (small|narrow)/.exec(name) ? [0, name.includes('small') ? 'small' : 'narrow', name.includes('small') ? '/open/order' : '/'] : []) as string[];
	const app = await filled(kind, steps, { change, code: process.env.SIDE === 'before' ? '../before' : undefined }); const problems: string[] = []; const from = Date.now(); const page = await open(app, link, widths[where] ?? {});
	page.on('pageerror', (error) => problems.push(error.message)); page.on('console', (one) => one.type() === 'error' && !/ERR_|Failed to load|404|autofocusing|focus-without-user-activation/.test(one.text()) && problems.push(one.text().slice(0, 200)));
	try { await does(page, app); check(!problems.length, `on the page: ${[...new Set(problems)].join('; ')}`); console.log(`ok    ${name} (${Date.now() - from} ms)`); }
	catch (error) { wrong.push(name); console.log(`WRONG ${name}\n      ${(error as Error).message.split('\n').slice(0, 12).join('\n      ')}${problems.length ? `\n      on the page: ${problems.join('; ')}` : ''}`); await page.screenshot({ path: join(out, 'failed', `try-${at}.png`) }).catch(() => undefined); }
	await page.context().close(); await app.stop();
}), isSafari ? 3 : 5);
void files; console.log(wrong.length ? `\n${wrong.length} went wrong` : '\nAll as it should be'); process.exitCode = wrong.length ? 1 : 0; await quit();
