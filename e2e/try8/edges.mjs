// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
// Stopping, failing, closing, two windows at once, and what's taken out of the file.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
	asks,
	closeList,
	comment,
	end,
	kept,
	mode,
	must,
	openApp,
	openBrowser,
	order,
	pins,
	sendButton,
	shot,
	step,
	until,
	wait,
} from './kit.mjs';

mode({ ms: 1000 });
let a = await openApp();
let { page } = a;
let b = await openBrowser(await a.link());
const find = (words) => kept().find((one) => one.words === words);
const send = async (where) => {
	await where.waitForSelector(sendButton);
	await where.click(sendButton);
};
const waits = (words) => until(`${words} to be sent again`, () => !find(words).sent);

await step('Send in two windows at once goes once', async () => {
	await comment(page, '.map', 'Shorter map');
	await comment(page, '#pay', 'Say the total');
	await b.waitForSelector('text=Send 2 comments');
	// Whichever is a moment later finds its button gone, or sends nothing.
	await Promise.all(
		[page, b].map((one) => one.click(sendButton, { timeout: 1500 }).catch(() => {})),
	);
	await until('answered', () => kept().every((one) => one.answer), 12_000);
	must('one message', asks().length === 1);
	return `${await page.locator('article').count()} in the chat`;
});
await step('stopped, its comments are to send again, and what waited too', async () => {
	mode({ ms: 20_000 });
	await closeList(page);
	await closeList(b);
	await comment(page, 'h1', 'Bigger title');
	await send(page);
	await until('asked', () => asks().length === 2);
	await comment(page, 'li:nth-child(1)', 'This one waits');
	await send(page);
	await page.waitForSelector('text=Waits its turn');
	await page.click('role=button[name="Stop"]');
	await waits('Bigger title');
	await waits('This one waits');
	await page.waitForSelector('text=Send 2 comments');
	return (await page.innerText('article:last-child')).replace(/\s+/g, ' ');
});
await step('waiting, one is changed, one deleted, then it is taken back', async () => {
	await page.fill('textarea[aria-label^="Message"]', 'Something slow');
	await page.keyboard.press('Enter');
	await page.waitForSelector('text=Claude Code is');
	await send(b);
	await page.waitForSelector('section[aria-label^="2 comments"]');
	await b.click('.markup > button[aria-label$=": Bigger title"]');
	await b.click('button.words');
	await b.fill('textarea[aria-label="Your comment"]', 'Much bigger title');
	await b.keyboard.press('Enter');
	await page.waitForSelector('section[aria-label^="2 comments"] >> text=Much bigger title');
	await b.click('.markup > button[aria-label$=": This one waits"]');
	await b.click('button[aria-label="Edit or delete"]');
	await b.click('role=menuitem[name="Delete"]');
	await page.waitForSelector('section[aria-label^="1 comment"] >> text=Much bigger title');
	await page.click('text=Take back');
	await waits('Much bigger title');
	must(
		'the deleted one owes nothing',
		!find('This one waits').heard && !find('This one waits').sent,
	);
	await page.click('role=button[name="Stop"]');
	await page.waitForSelector('text=Send 1 comment');
});
await step('the app is killed in the middle: they are to send again', async () => {
	await send(page);
	await until('begun', () => find('Much bigger title').sent?.begun);
	await a.kill();
	must('still sent, on disk', find('Much bigger title').sent);
	await b.waitForSelector('text=The app is closed');
	// What was deleted long ago, with its picture, and what the agent has yet to hear of.
	const old = { ...find('This one waits'), deleted: '2026-01-01T00:00:00.000Z' };
	const all = kept().filter((one) => one.id !== old.id);
	const owed = { ...old, id: 'owed-to-the-agent', words: 'Owed', heard: 'Owed' };
	writeFileSync(join(order, 'comments.json'), JSON.stringify([...all, old, owed]));
	mkdirSync(join(order, 'pictures'), { recursive: true });
	writeFileSync(join(order, `pictures/${old.id}.png`), 'x');
	mode({ ms: 1000 });
	a = await openApp();
	page = a.page;
	await waits('Much bigger title');
	await page.waitForSelector('text=Send 1 comment');
	await until('the old one gone', () => !kept().some((one) => one.id === old.id));
	must('its picture too', !existsSync(join(order, `pictures/${old.id}.png`)));
	must('the owed one kept', find('Owed'));
	return (await page.innerText('article:last-child')).replace(/\s+/g, ' ');
});
await step('the browser, back by itself, sends; signed out, it says so there', async () => {
	mode({ ms: 500, how: 'out' });
	await b.waitForSelector('text=Live with the app', { timeout: 15_000 });
	await send(b);
	await b.waitForSelector('text=Nothing came of that.');
	await wait(300);
	await shot(b, 'browser-1-trouble');
	await waits('Much bigger title');
	const says = (await b.innerText('.stage [role=status] >> nth=0')).replace(/\s+/g, ' ');
	mode({ ms: 500 });
	await b.click('.stage button[aria-label="Close"]');
	await send(b);
	await until('answered', () => find('Much bigger title').answer, 12_000);
	must('told of the owed one', asks().at(-1).text.includes('"said": "Owed"'));
	return says;
});
await step('the browser at full width, answered', async () => {
	await b.waitForSelector('#comments');
	await b.waitForSelector('iframe[title$="version 3"]:not(.waiting)');
	await wait(300);
	await shot(b, 'browser-2-back');
	return (await pins(b)).join(' · ');
});
await step('with the app closed, Send waits and says why', async () => {
	await closeList(b);
	await comment(b, '#change', 'Say Edit');
	await a.quit();
	await b.waitForSelector(`${sendButton}:disabled`);
	return b.getAttribute(sendButton, 'title');
});
await end();
