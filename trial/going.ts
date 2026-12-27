// Comments that go by themselves, tried as someone would, with the real waits: by mouse, keyboard and touch.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContextOptions, Page } from '@playwright/test';
import { all, button, frame, inside, isSafari, type Kind, kept, letter, middle, open, out, quit, row, type Running, run, settled, widths } from './app.ts';

mkdirSync(join(out, 'failed'), { recursive: true });
type Try = { name: string; group: string; kind?: Kind; path?: string; size?: string; told?: boolean; more?: BrowserContextOptions; does: (page: Page, app: Running) => Promise<unknown> };
const tries: Try[] = [];
let group = 'wait';
const attempt = (name: string, does: Try['does'], more: Omit<Try, 'name' | 'does' | 'group'> = {}) => tries.push({ name, does, group, ...more });
function check(is: unknown, what: string): asserts is { if (!is) throw new Error(what); }
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Waits for that, and gives how long it took. */
const until = async (what: string, is: () => Promise<unknown> | unknown, most = 20_000) => {
	const from = Date.now();
	while (Date.now() - from < most) { if (await Promise.resolve(is()).catch(() => false)) return Date.now() - from; await sleep(60); }
	throw new Error(`Not so within ${most / 1000} s: ${what}`);
};
const within = (took: number, least: number, most: number, what: string) => check(took >= least && took <= most, `${what} took ${took} ms, not ${least} to ${most}`);
const isTouch = (page: Page) => page.evaluate(() => matchMedia('(pointer: coarse)').matches);
const field = (page: Page) => page.getByRole('textbox', { name: 'Your comment' });
const message = (page: Page) => page.getByRole('textbox', { name: /^Message to/ });
const pin = (page: Page, number: number) => page.locator('.markup').getByRole('button', { name: new RegExp(`^Comment ${number},`) });
const says = async (page: Page, number: number) => (await pin(page, number).getAttribute('aria-label')) ?? '';
const press = async (page: Page, selector: string) => { const { x, y } = await middle(page, selector); await ((await isTouch(page)) ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)); await field(page).waitFor(); };
const comment = async (page: Page, words: string, selector = '#pay') => { await press(page, selector); await field(page).fill(words); await page.keyboard.press('Enter'); await until('the box closed', async () => (await field(page).count()) === 0); };
const heard = (app: Running) => app.heard().filter(({ asked }) => !/^This is from the app/.test(asked));
const none = async (app: Running, ms: number, what: string, had = 0) => { const from = Date.now(); while (Date.now() - from < ms) { check(heard(app).length === had, `${what}: ${heard(app).length - had} went after ${Date.now() - from} ms`); await sleep(100); } };
const went = (app: Running, count: number, most?: number) => until(`${count} messages went`, () => heard(app).length >= count, most);
const words = (app: Running, at: number) => [...(heard(app)[at]?.asked.split('\n\nNow:').at(-1) ?? '').matchAll(/"says": "([^"]*)"/g)].map(([, one]) => one).filter((one) => !/^What you changed/.test(one ?? ''));
const from = (app: Running, at: number) => /index\.html is version ([A-Z]+ at v\d+(?: again)?)/.exec(heard(app)[at]?.asked.split('\n\nNow:').at(-1) ?? '')?.[1];
const shows = async (page: Page) => (await frame(page).getAttribute('title'))?.replace(/^.*version /, '');
const onIt = (page: Page) => page.getByText(/is on it|\bOn it\b/);
const isDone = async (app: Running, answers: number) => until('the agent is done', () => (kept(app, 'comments.json') as { answer?: object }[]).filter(({ answer }) => answer).length >= answers, 30_000);
const running = (page: Page) => page.locator('.markup button svg .left').first().evaluate((one) => one.getAnimations().map((run) => ({ is: run.playState, offset: Number.parseFloat(getComputedStyle(one).strokeDashoffset) }))[0]);
const history = (page: Page) => button(page, /^History/);
const shot = (page: Page, name: string) => page.screenshot({ path: join(out, 'failed', `${name}.png`) });

attempt('one goes 10 s after, by itself, and comes back answered', async (page, app) => {
	await comment(page, 'Show the total on this button'); const added = Date.now();
	check(/sends by itself/.test(await says(page, 1)), await says(page, 1));
	await until('its ring runs', async () => (await running(page))?.is === 'running', 2000);
	check((await page.getByRole('button', { name: /^Send \d|^Send now/ }).count()) === 0, 'there is a Send in the toolbar');
	await shot(page, 'waiting'); await went(app, 1); within(Date.now() - added, 9400, 12_500, 'it');
	check(words(app, 0).join() === 'Show the total on this button', words(app, 0).join()); check(from(app, 0) === 'A at v3', String(from(app, 0)));
	await until('it’s sent', async () => /, sent/.test(await says(page, 1)));
	await isDone(app, 1); await until('v4 shows', async () => (await shows(page)) === 'A, v4'); await until('its pin is done', async () => /, done/.test(await says(page, 1)));
	await none(app, 12_000, 'nothing more', 1);
});
attempt('two go as one message, 10 s after the second', async (page, app) => {
	await comment(page, 'Show the total here'); await none(app, 6000, 'in between'); await comment(page, 'Make this wider', '#change'); const second = Date.now();
	await went(app, 1); within(Date.now() - second, 9400, 12_500, 'they'); check(words(app, 0).length === 2, words(app, 0).join()); check(heard(app).length === 1, 'two messages');
});
attempt('an empty box just opened holds them, and closed the time starts over', async (page, app) => {
	await comment(page, 'Show the total here'); await sleep(5000); await press(page, '#change'); await sleep(300); check((await running(page)) === undefined, 'the ring still runs');
	await none(app, 13_000, 'with a box open'); await page.keyboard.press('Escape'); await until('it closed', async () => (await field(page).count()) === 0); const shut = Date.now();
	await went(app, 1); within(Date.now() - shut, 9400, 12_500, 'it');
});
attempt('opening one that waits holds them, too', async (page, app) => {
	await comment(page, 'Show the total here'); await sleep(4000); await pin(page, 1).click(); const note = page.getByRole('region', { name: 'Comment' }).filter({ hasText: 'Show the total here' }); await note.waitFor(); check((await note.innerText()).includes('Sends by itself'), await note.innerText()); await shot(page, 'opened');
	await none(app, 12_000, 'with it open'); await page.keyboard.press('Escape'); await note.waitFor({ state: 'hidden' }); const shut = Date.now(); await went(app, 1); within(Date.now() - shut, 9400, 12_500, 'it');
});
attempt('only looking and scrolling don’t hold them', async (page, app) => {
	await comment(page, 'Show the total here'); const added = Date.now(); const { x, y } = await middle(page, 'h1');
	for (let turn = 0; turn < 16 && !heard(app).length; turn++) { await page.mouse.move(x + turn * 9, y + 160); await page.mouse.wheel(0, turn % 2 ? 90 : -90); await sleep(600); }
	await went(app, 1); within(Date.now() - added, 9400, 12_800, 'it');
});
attempt('a line that’s drawn for long holds them', async (page, app) => {
	await comment(page, 'Show the total here'); await page.keyboard.press('d'); await sleep(200); const { x, y } = await middle(page, 'h1');
	await page.mouse.move(x, y + 100); await page.mouse.down(); for (let turn = 0; turn < 26; turn++) { await page.mouse.move(x + turn * 5, y + 100 + (turn % 5) * 6); await sleep(500); } check(!heard(app).length, 'it went as the line was drawn');
	await page.mouse.up(); await field(page).waitFor(); await field(page).fill('Move this up'); await page.keyboard.press('Enter'); const done = Date.now(); await went(app, 1); within(Date.now() - done, 9400, 12_800, 'they'); check(words(app, 0).length === 2, words(app, 0).join());
});
attempt('one deleted before it goes isn’t sent, and its Undo holds the other', async (page, app) => {
	await comment(page, 'Show the total here'); await comment(page, 'Make this wider', '#change'); await pin(page, 2).click(); await button(page, 'Edit or delete').click(); await page.getByRole('menuitem', { name: 'Delete' }).click(); await page.getByText('Comment deleted').waitFor(); const gone = Date.now();
	await went(app, 1, 25_000); within(Date.now() - gone, 15_000, 19_500, 'after a delete and its Undo'); check(words(app, 0).join() === 'Show the total here', words(app, 0).join());
});
attempt('one edited before it goes, goes as it is then', async (page, app) => {
	await comment(page, 'Show the total here'); await sleep(3000); await pin(page, 1).click(); await button(page, /^Show the total here/).click(); await field(page).fill('Show the total in green'); await page.keyboard.press('Enter'); await until('the box closed', async () => (await field(page).count()) === 0); const saved = Date.now();
	await went(app, 1); within(Date.now() - saved, 9400, 12_500, 'it'); check(words(app, 0).join() === 'Show the total in green', words(app, 0).join());
});
attempt('a box left half-written holds them and the page a minute, and stays as it is', async (page, app) => {
	await comment(page, 'Show the total here'); await press(page, '#change'); await field(page).fill('Half of a thou'); const typed = Date.now(); await none(app, 50_000, 'in the first 50 s');
	await went(app, 1, 25_000); within(Date.now() - typed, 58_000, 66_000, 'they'); check(words(app, 0).join() === 'Show the total here', words(app, 0).join()); await isDone(app, 1); await until('v4 shows under it', async () => (await shows(page)) === 'A, v4', 5000); await sleep(400);
	check((await field(page).inputValue()) === 'Half of a thou', 'the draft changed'); await shot(page, 'page-stays');
	await field(page).fill('Half of a thought, whole now'); await page.keyboard.press('Enter'); await until('the box closed', async () => (await field(page).count()) === 0);
	await went(app, 2); check(from(app, 1) === 'A at v4', `the next is from ${from(app, 1)}`); check(words(app, 1).join() === 'Half of a thought, whole now', words(app, 1).join());
});

group = 'work';
attempt('what’s added while it works goes next, on what it made', async (page, app) => {
	await comment(page, 'Make this darker, very slowly'); await went(app, 1); await onIt(page).waitFor(); await comment(page, 'And this wider', '#change'); await comment(page, 'And this name green', 'h1'); check(/sends when claude code is done/.test(await says(page, 2)), await says(page, 2)); await shot(page, 'collecting');
	check(heard(app).length === 1, 'it went meanwhile'); await isDone(app, 1); await went(app, 2); check(words(app, 1).length === 2, words(app, 1).join()); check(from(app, 1) === 'A at v4', String(from(app, 1))); await isDone(app, 3); await until('v5 shows', async () => (await shows(page)) === 'A, v5');
});
attempt('on an older step it goes to that one, and written as that’s changed to what came of it', async (page, app) => {
	await history(page).click(); await row(page, /^v2/).click(); await until('v2 shows', async () => (await shows(page)) === 'A, v2'); await comment(page, 'Make this darker, very slowly'); await went(app, 1); check(from(app, 0) === 'A at v2 again', String(from(app, 0)));
	await comment(page, 'And this wider', '#change'); await isDone(app, 1); await until('it goes on to v4', async () => (await shows(page)) === 'A, v4'); await went(app, 2); check(from(app, 1) === 'A at v4', `the next is from ${from(app, 1)}`);
});
attempt('on two versions, each goes to its own', async (page, app) => {
	await letter(page, 'B').click(); await until('B shows', async () => (await shows(page)) === 'B, v3'); await comment(page, 'Show the total here'); await letter(page, 'A').click(); await until('A shows', async () => (await shows(page)) === 'A, v1'); await comment(page, 'Say how many here'); const last = Date.now();
	await went(app, 1); within(Date.now() - last, 9400, 12_500, 'the first'); await went(app, 2, 25_000); check(from(app, 0) === 'B at v3' && from(app, 1) === 'A at v1', `${from(app, 0)}, then ${from(app, 1)}`); await isDone(app, 2);
}, { kind: 'three' });
attempt('words in the chat hold what’s on the same version alone', async (page, app) => {
	await letter(page, 'B').click(); await until('B shows', async () => (await shows(page)) === 'B, v3'); await comment(page, 'Show the total here'); await letter(page, 'A').click(); await until('A shows', async () => (await shows(page)) === 'A, v1'); await comment(page, 'Say how many here');
	const from0 = Date.now(); while (Date.now() - from0 < 16_000) { await message(page).pressSequentially('and '); await sleep(700); } check(heard(app).length === 1 && from(app, 0) === 'B at v3', `${heard(app).length} went, from ${from(app, 0)}`);
	await message(page).fill(''); const done = Date.now(); await went(app, 2, 25_000); within(Date.now() - done, 9000, 13_500, 'A’s'); check(from(app, 1) === 'A at v1', String(from(app, 1)));
}, { kind: 'three' });
attempt('stopped: they come back, stay, and go with the next', async (page, app) => {
	await comment(page, 'Make this darker, very slowly'); await went(app, 1); await sleep(800); await button(page, 'Stop').click(); await page.getByText('Your comments are back on the prototype.').waitFor(); await until('it says so', async () => /not sent/.test(await says(page, 1))); await none(app, 14_000, 'after a stop', 1);
	await pin(page, 1).click(); check((await page.getByText('You stopped it. It will be sent with your next one.').count()) === 1, await page.locator('.markup').innerText()); await shot(page, 'stopped'); await page.keyboard.press('Escape');
	await comment(page, 'Make this wider', '#change'); await went(app, 2); check(words(app, 1).length === 2, words(app, 1).join());
});
attempt('changed once it has them: with the next message', async (page, app) => {
	await comment(page, 'Make this darker, very slowly'); await went(app, 1); await sleep(600); await pin(page, 1).click(); await button(page, /^Make this darker/).click(); await field(page).fill('Make this lighter'); await page.keyboard.press('Enter'); await until('the box closed', async () => (await field(page).count()) === 0);
	await went(app, 2, 30_000); check(words(app, 1).join() === 'Make this lighter', words(app, 1).join()); check(/"before": "Make this darker/.test(heard(app)[1]?.asked ?? ''), 'it isn’t told what it was');
});

group = 'keeps';
attempt('two windows, one wait: held by either, and it goes once, with the first closed', async (page, app) => {
	const other = await page.context().newPage(); await other.goto('/open/order'); await settled(other); await other.bringToFront(); await comment(other, 'Show the total here'); await page.bringToFront(); await until('the app has it, waiting', async () => /sends by itself/.test(await says(page, 1)));
	await press(page, '#change'); await none(app, 12_000, 'held by the other window'); await page.keyboard.press('Escape'); await until('it closed', async () => (await field(page).count()) === 0); const shut = Date.now(); await sleep(1500); await other.close(); await page.goto('about:blank');
	await went(app, 1); within(Date.now() - shut, 9400, 12_800, 'it'); await sleep(4000); check(heard(app).length === 1, `${heard(app).length} times`);
});
attempt('a window closed with a box open holds nothing', async (page, app) => {
	const other = await page.context().newPage(); await other.goto('/open/order'); await settled(other); await other.bringToFront(); await comment(other, 'Show the total here'); await press(other, '#change'); await sleep(500); await other.close(); const shut = Date.now(); await page.bringToFront(); await went(app, 1, 20_000); within(Date.now() - shut, 9000, 13_500, 'it');
});
attempt('the app closed and opened again: the time starts over, and it goes once', async (page, app) => {
	await comment(page, 'Show the total here'); await sleep(3000); await app.stop(); await until('it says the app is closed', async () => /not sent yet/.test(await says(page, 1)), 10_000); await shot(page, 'app-closed'); await sleep(8000); check(!heard(app).length, 'it went as it closed'); const again = await app.again(); const back = Date.now();
	await until('it waits again', async () => /sends by itself/.test(await says(page, 1)), 15_000); await went(app, 1); within(Date.now() - back, 9400, 18_000, 'it'); await sleep(5000); check(heard(app).length === 1, `${heard(app).length} times`); await again.stop();
});
attempt('closed as the agent is at it: it comes back, and goes again', async (page, app) => {
	await comment(page, 'Make this darker, very slowly'); await went(app, 1); await sleep(1000); await app.stop('SIGKILL'); await sleep(1000); const again = await app.again(); await until('it waits again', async () => /sends by itself/.test(await says(page, 1)), 15_000); await went(app, 2); await isDone(app, 1); await again.stop();
});
attempt('asleep past its time: it starts over once awake', async (page, app) => {
	await comment(page, 'Show the total here'); await sleep(5000); process.kill(app.pid, 'SIGSTOP'); await sleep(12_000); check(!heard(app).length, 'it went asleep'); process.kill(app.pid, 'SIGCONT'); const awake = Date.now(); await went(app, 1); within(Date.now() - awake, 9200, 13_000, 'it');
});
attempt('signed out: it says why, and goes by itself once signed in', async (page, app) => {
	writeFileSync(`${app.log}.signedout`, ''); await comment(page, 'Show the total here'); await page.getByText('Claude Code isn’t signed in.').or(page.getByText("Claude Code isn't signed in.")).first().waitFor({ timeout: 16_000 }); await until('the notice', async () => (await page.getByRole('status').filter({ hasText: 'Not sent.' }).count()) > 0); await shot(page, 'signed-out'); await none(app, 9000, 'signed out');
	rmSync(`${app.log}.signedout`); await went(app, 1, 26_000);
});
attempt('a limit whose end is known: it goes by itself then, and no sooner', async (page, app) => {
	const ends = Date.now() + 32_000; writeFileSync(`${app.log}.limit`, String(Math.ceil(ends / 1000))); await comment(page, 'Show the total here'); await went(app, 1); await until('it’s back', async () => /not sent/.test(await says(page, 1))); await pin(page, 1).click(); check(/It will be sent at \d+:\d\d/.test(await page.locator('.markup').innerText()), await page.locator('.markup').innerText()); await shot(page, 'limit'); await page.keyboard.press('Escape');
	await until('its end', () => Date.now() > ends, 40_000); check(heard(app).length === 1, `${heard(app).length} before its end`); rmSync(`${app.log}.limit`); await went(app, 2, 32_000); await isDone(app, 1);
});
attempt('a message that fails isn’t tried again, until someone does', async (page, app) => {
	writeFileSync(`${app.log}.fails`, ''); await comment(page, 'Show the total here'); await went(app, 1); await until('it’s back', async () => /not sent/.test(await says(page, 1))); await none(app, 24_000, 'after it failed', 1); await button(page, 'All comments').click(); await shot(page, 'failed-list'); rmSync(`${app.log}.fails`); await button(page, 'Try again').click(); await went(app, 2, 6000); await isDone(app, 1);
});

group = 'first';
attempt('the first time: nothing goes before the note is closed, and it’s said once', async (page, app) => {
	await comment(page, 'Show the total here'); const note = page.getByRole('status').filter({ hasText: 'Comments send themselves' }); await note.waitFor(); check(/waits for your ok/.test(await says(page, 1)), await says(page, 1)); await shot(page, 'first-time'); const other = await page.context().newPage(); await other.goto('/open/order'); await settled(other); await other.bringToFront(); await other.getByText('Comments send themselves').waitFor(); await page.bringToFront(); await none(app, 14_000, 'before OK'); await note.getByRole('button', { name: 'OK' }).click(); const ok = Date.now(); await note.waitFor({ state: 'hidden' }); await other.bringToFront(); await until('it’s gone from the other window', async () => (await other.getByText('Comments send themselves').count()) === 0, 4000); await page.bringToFront(); await went(app, 1); within(Date.now() - ok, 9400, 12_800, 'it'); await isDone(app, 1);
	await sleep(1500); await page.keyboard.press('Escape'); await comment(page, 'Make this wider', '#change'); await sleep(1000); check((await note.count()) === 0, 'it’s said again'); await went(app, 2);
}, { told: false });
attempt('by keyboard alone', async (page, app) => {
	await page.getByRole('application').focus(); await page.keyboard.press('ArrowDown'); await sleep(200); await page.keyboard.press('ArrowDown'); await sleep(200); await page.keyboard.press('Enter'); await field(page).waitFor(); await page.keyboard.type('Say more here'); await page.keyboard.press('Enter'); await until('it closed', async () => (await field(page).count()) === 0); const added = Date.now(); await went(app, 1); within(Date.now() - added, 9400, 12_800, 'it');
});
attempt('with less motion the ring is whole, and still', async (page, app) => {
	await comment(page, 'Show the total here'); await sleep(3000); check((await running(page)) === undefined, 'it moves'); check((await page.locator('.markup button svg .left').first().evaluate((one) => getComputedStyle(one).strokeDashoffset)) === '0px', 'it isn’t whole'); await shot(page, 'still'); await went(app, 1);
}, { more: { reducedMotion: 'reduce' } });
attempt('the ring doesn’t jump back as the page scrolls', async (page) => {
	await comment(page, 'Show the total here'); await sleep(4000); const before = await running(page); const { x, y } = await middle(page, 'h1'); await page.mouse.move(x, y + 160); await page.mouse.wheel(0, 120); await sleep(300); const after = await running(page); check(before && after && after.offset > before.offset && after.offset < 60, `${JSON.stringify(before)}, then ${JSON.stringify(after)}`);
});
for (const size of ['phone', 'tablet']) attempt(`by touch on a ${size}: it goes by itself, and the page stays under the sheet`, async (page, app) => {
	await comment(page, 'Show the total here'); const added = Date.now(); check(/sends by itself/.test(await says(page, 1)), await says(page, 1)); await sleep(700); await shot(page, `touch-${size}`); await went(app, 1); within(Date.now() - added, 9400, 12_800, 'it');
	await press(page, '#change'); await isDone(app, 1); await sleep(1200); check((await shows(page)) === 'A, v3', `it shows ${await shows(page)} under the box`); await field(page).fill('Make this wider'); await page.keyboard.press('Enter'); await until('v4 shows then', async () => (await shows(page)) === 'A, v4', 6000); await went(app, 2);
}, { path: '/open/order', size });


// What the first review found, each as someone would meet it.
group = 'again';
const draft = (page: Page, words: string) => page.locator('.markup').getByRole('button', { name: new RegExp(`^Go on writing: ${words}`) });
const isShut = (page: Page) => until('the box closed', async () => (await field(page).count()) === 0, 4000);
const pick = async (page: Page, agent: string) => { await page.getByRole('button', { name: /^Agent: / }).click(); await row(page, new RegExp(`^${agent}`)).click(); };
const text = async (page: Page) => (await page.locator('.markup').innerText()).replace(/\s+/g, ' ');
attempt('left without its ↑ it stays a draft, wherever they press, and never goes', async (page, app) => {
	await press(page, '#change'); await field(page).fill('Make this green and'); await message(page).click(); await isShut(page); await draft(page, 'Make this green and').waitFor(); check((await pin(page, 1).count()) === 0, 'it’s a comment'); await shot(page, 'left-a-draft');
	await press(page, '#pay'); await field(page).fill('Say how many'); await page.getByRole('tab', { name: /^Use/ }).first().click(); await isShut(page); await draft(page, 'Say how many').waitFor(); await none(app, 13_000, 'of two drafts');
	await page.getByRole('tab', { name: /^Comment/ }).first().click(); await draft(page, 'Say how many').click(); check((await field(page).inputValue()) === 'Say how many', await field(page).inputValue()); await field(page).fill('Say how many are in it'); await page.keyboard.press('Enter'); await isShut(page); const sent = Date.now(); await went(app, 1); within(Date.now() - sent, 9400, 12_500, 'it'); check(words(app, 0).join() === 'Say how many are in it', words(app, 0).join()); check((await draft(page, 'Make this green and').count()) === 1, 'the other draft is gone');
});
attempt('a draft left for another version is there on the way back, and holds nothing', async (page, app) => {
	await letter(page, 'B').click(); await until('B shows', async () => (await shows(page)) === 'B, v3'); await comment(page, 'Show the total here'); await press(page, '#change'); await field(page).fill('Half a thought'); await letter(page, 'A').click(); await until('A shows', async () => (await shows(page)) === 'A, v1'); const left = Date.now();
	await went(app, 1); within(Date.now() - left, 9000, 13_000, 'the finished one'); check(words(app, 0).join() === 'Show the total here', words(app, 0).join()); await letter(page, 'B').click(); await draft(page, 'Half a thought').waitFor(); await isDone(app, 1); await none(app, 12_000, 'of the draft', 1);
}, { kind: 'three' });
attempt('a change to one it did, left without its ✓, isn’t sent', async (page, app) => {
	await comment(page, 'Show the total here'); await went(app, 1); await isDone(app, 1); await until('its pin is done', async () => /, done/.test(await says(page, 1))); await sleep(600); await page.keyboard.press('Escape'); await pin(page, 1).click(); await button(page, /^Show the total here/).click(); await field(page).fill('Show it in red and'); await message(page).click(); await isShut(page);
	await none(app, 13_000, 'after a change left half way', 1); check(/, done/.test(await says(page, 1)), await says(page, 1)); await pin(page, 1).click(); await button(page, 'Go on with your unsent change').click(); check((await field(page).inputValue()) === 'Show it in red and', await field(page).inputValue()); await page.keyboard.press('Enter'); await isShut(page); await went(app, 2);
});
attempt('words in the chat hold what they’re about as that changes', async (page, app) => {
	await letter(page, 'B').click(); await until('B shows', async () => (await shows(page)) === 'B, v3'); await comment(page, 'Show the total here'); await letter(page, 'A').click(); await until('A shows', async () => (await shows(page)) === 'A, v1'); await comment(page, 'Say how many here'); await message(page).pressSequentially('and also'); await sleep(2500);
	check(/sends by itself/.test(await says(page, 1)), `A’s says ${await says(page, 1)}`); check((await page.locator('.markup button svg .left').count()) === 1, 'A’s has no ring'); check((await running(page)) === undefined, 'A’s ring runs'); await sleep(4000); await letter(page, 'B').click(); const over = Date.now(); await until('B shows', async () => (await shows(page)) === 'B, v3'); await sleep(400); check((await running(page)) === undefined, 'B’s ring runs');
	await went(app, 1); within(Date.now() - over, 9000, 12_500, 'A’s'); check(from(app, 0) === 'A at v1', String(from(app, 0))); await isDone(app, 1); await none(app, 9000, 'of B’s, with words about it', 1); await message(page).fill(''); const done = Date.now(); await went(app, 2); within(Date.now() - done, 9000, 12_500, 'B’s'); check(from(app, 1) === 'B at v3', String(from(app, 1)));
}, { kind: 'three' });
attempt('words left in the chat of another prototype hold nothing', async (page, app) => {
	await comment(page, 'Show the total here'); await message(page).pressSequentially('and also'); await sleep(1500); await page.getByRole('button', { name: /^Prototype: / }).click(); await row(page, /^New/).click(); const left = Date.now(); await went(app, 1); within(Date.now() - left, 9000, 12_500, 'it');
});
attempt('the page doesn’t change under one finger or two', async (page, app) => {
	if (isSafari) return; // It can't be told to touch twice at once.
	const touch = await page.context().newCDPSession(page); const points = (...all: { x: number; y: number }[]) => all.map(({ x, y }, id) => ({ x, y, id }));
	await comment(page, 'Make this darker, very slowly'); await went(app, 1); const { x, y } = await middle(page, 'h1'); const one = { x, y: y + 160 }; const two = { x: x + 60, y: y + 200 };
	await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(one) }); await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(one, two) });
	const begun = Date.now(); let step = 0; while (!(kept(app, 'comments.json') as { answer?: object }[]).some(({ answer }) => answer) || step < 20) { check(Date.now() - begun < 30_000, 'the agent never ended'); step += 1; const by = step % 2 ? 24 : 0; await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points({ x: one.x, y: one.y - by }, { x: two.x, y: two.y - by }) }); await sleep(150); }
	await sleep(1500); check((await shows(page)) === 'A, v3', `under two fingers it shows ${await shows(page)}`); await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await until('v4 shows once they’re up', async () => (await shows(page)) === 'A, v4', 4000); await sleep(600); if (await page.locator('#comments').count()) await page.keyboard.press('Escape');
	await comment(page, 'And this, very slowly', '#change'); await went(app, 2); const at = await middle(page, '#pay'); await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(at) }); await isDone(app, 2); await sleep(1500); check((await shows(page)) === 'A, v4', `under one finger it shows ${await shows(page)}`); await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await field(page).waitFor(); await sleep(600); check((await shows(page)) === 'A, v4', `under the box it shows ${await shows(page)}`); check(/Check out/.test(await text(page)), await text(page)); await page.keyboard.press('Escape'); await until('v5 shows then', async () => (await shows(page)) === 'A, v5', 4000);
}, { path: '/open/order', size: 'phone' });
attempt('the first note names who’s picked, and stays as one that waits is read', async (page, app) => {
	writeFileSync(`${app.log}.codex`, ''); await page.reload(); await settled(page); const note = page.getByRole('status').filter({ hasText: 'Comments send themselves' }); await comment(page, 'Show the total here'); await note.filter({ hasText: 'to Claude Code' }).waitFor(); await pin(page, 1).click(); await until('it’s read', async () => /Waits for your OK/.test(await text(page))); await sleep(400); check((await note.count()) === 1, 'the note went as it was read'); await shot(page, 'first-read');
	await page.keyboard.press('Escape'); await pick(page, 'Codex'); await note.filter({ hasText: 'to Codex' }).waitFor({ timeout: 3000 }); await note.getByRole('button', { name: 'OK' }).click(); const ok = Date.now(); await went(app, 1); within(Date.now() - ok, 9400, 12_500, 'it'); check(app.heard()[0] && 'by' in app.heard()[0], 'it went to Claude Code'); await isDone(app, 1);
}, { told: false });
attempt('what one agent failed at goes to the other once that’s picked, after its 10 s', async (page, app) => {
	writeFileSync(`${app.log}.codex`, ''); writeFileSync(`${app.log}.fails`, ''); await page.reload(); await settled(page); await comment(page, 'Show the total here'); await went(app, 1); await until('it’s back', async () => /not sent/.test(await says(page, 1))); await sleep(2000); await pick(page, 'Codex'); const picked = Date.now(); await until('it waits', async () => /sends by itself/.test(await says(page, 1)), 3000); await went(app, 2); within(Date.now() - picked, 9400, 12_500, 'it'); check('by' in app.heard()[1], 'it went to Claude Code again'); await isDone(app, 1);
});
attempt('Codex at its limit: it goes by itself once that’s over, and no sooner', async (page, app) => {
	writeFileSync(`${app.log}.codex`, ''); await page.reload(); await settled(page); await pick(page, 'Codex'); const ends = Date.now() + 34_000; writeFileSync(`${app.log}.codexlimit`, String(Math.ceil(ends / 1000))); await comment(page, 'Show the total here'); await went(app, 1); await until('it’s back', async () => /not sent/.test(await says(page, 1))); await pin(page, 1).click(); check(/You've hit your usage limit\. It will be sent at \d+:\d\d/.test(await text(page)), await text(page)); await shot(page, 'codex-limit'); await page.keyboard.press('Escape');
	await until('its end', () => Date.now() > ends, 40_000); check(heard(app).length === 1, `${heard(app).length} before its end`); rmSync(`${app.log}.codexlimit`); await went(app, 2, 32_000); await isDone(app, 1);
});
attempt('after a failure, a message in the chat that’s done starts its 10 s, and it doesn’t go at once', async (page, app) => {
	writeFileSync(`${app.log}.fails`, ''); await comment(page, 'Show the total here'); await went(app, 1); await until('it’s back', async () => /not sent/.test(await says(page, 1))); await sleep(12_000); rmSync(`${app.log}.fails`); await message(page).fill('Make the prices bigger'); await page.keyboard.press('Enter'); await went(app, 2, 5000); await until('v4 is made', async () => (await shows(page)) === 'A, v4'); await onIt(page).waitFor({ state: 'hidden' }); const done = Date.now(); check(heard(app).length === 2, 'it went at once'); await went(app, 3); within(Date.now() - done, 8800, 12_500, 'it'); check(words(app, 2).join() === 'Show the total here', words(app, 2).join());
});
attempt('what kept one that’s deleted isn’t said of the next', async (page, app) => {
	writeFileSync(`${app.log}.signedout`, ''); await comment(page, 'Show the total here'); const not = page.locator('.pointer-events-auto[role="status"]').filter({ hasText: 'Not sent.' }); await not.waitFor({ timeout: 16_000 }); await pin(page, 1).click(); await button(page, 'Edit or delete').click(); await page.getByRole('menuitem', { name: 'Delete' }).click(); await page.getByText('Comment deleted').waitFor(); await page.keyboard.press('Escape'); rmSync(`${app.log}.signedout`); await sleep(500);
	await comment(page, 'Make this wider', '#change'); const added = Date.now(); while (Date.now() - added < 3000) { check((await not.count()) === 0, 'it says Not sent.'); check(!/, not sent:/.test(await says(page, 1)), await says(page, 1)); await sleep(60); } await went(app, 1); within(Date.now() - added, 9400, 13_000, 'it');
});
attempt('an older step’s list says nothing of what Stop kept back on the newest', async (page, app) => {
	await history(page).click(); await row(page, /^v2/).click(); await until('v2 shows', async () => (await shows(page)) === 'A, v2'); await comment(page, 'Make this darker'); await went(app, 1); await isDone(app, 1); await until('it goes on to v4', async () => (await shows(page)) === 'A, v4'); await sleep(600); await page.keyboard.press('Escape'); await comment(page, 'And this wider, very slowly', '#change'); await went(app, 2); await sleep(800); await button(page, 'Stop').click(); await until('it says so', async () => /not sent/.test(await says(page, 2)));
	const list = page.locator('#comments'); if (!(await list.count())) await button(page, /^All comments/).click(); await list.waitFor(); check(/You stopped it/.test(await list.innerText()) && (await list.getByRole('button', { name: 'Try again' }).count()) === 1, await list.innerText()); await shot(page, 'stopped-list'); await page.keyboard.press('Escape');
	await history(page).click(); await row(page, /^v2/).click(); await until('v2 shows', async () => (await shows(page)) === 'A, v2'); if (!(await list.count())) await button(page, /^All comments/).click(); await list.waitFor(); check(/Make this darker/.test(await list.innerText()) && !/You stopped it|Try again/.test(await list.innerText()), await list.innerText());
});

const only = process.env.GROUP; const wrong: string[] = [];
await all(tries.filter((one) => (!only || one.group === only) && (!process.env.ONLY || one.name.includes(process.env.ONLY))).map(({ name, kind = 'one', path = '/', size = 'desktop', told = true, more, does }, at) => async () => {
	const app = await run(kind, { told, bare: true }); const problems: string[] = []; const began = Date.now();
	const page = await open(app, path, { ...widths[size], ...more });
	page.on('pageerror', (error) => problems.push(error.message)); page.on('console', (one) => one.type() === 'error' && !/ERR_|Failed to load|404|autofocusing|focus-without-user-activation/.test(one.text()) && problems.push(one.text().slice(0, 200)));
	try { await does(page, app); check(!problems.length, `on the page: ${[...new Set(problems)].join('; ')}`); console.log(`ok    ${name} (${Date.now() - began} ms)`); }
	catch (error) { wrong.push(name); console.log(`WRONG ${name}\n      ${(error as Error).message.split('\n').slice(0, 14).join('\n      ')}${problems.length ? `\n      on the page: ${problems.join('; ')}` : ''}\n      heard ${heard(app).length}`); await page.screenshot({ path: join(out, 'failed', `${only ?? 'all'}-${at}.png`) }).catch(() => undefined); }
	await page.context().close().catch(() => undefined); await app.stop().catch(() => undefined);
}), isSafari ? 3 : 5);
console.log(wrong.length ? `\n${wrong.length} went wrong` : '\nAll as it should be'); process.exitCode = wrong.length ? 1 : 0; await quit();
