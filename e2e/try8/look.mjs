// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
// The loop as a person goes through it, in the app, a browser and on a phone, with pictures.
import { statSync } from 'node:fs';
import {
	asks,
	begin,
	comment,
	end,
	kept,
	mode,
	must,
	openApp,
	openBrowser,
	pins,
	sendButton,
	shot,
	step,
	until,
	versions,
	wait,
} from './kit.mjs';

mode({ ms: 2500 });
const a = await openApp();
const { page } = a;
const link = await a.link();
const b = await openBrowser(link);
const phone = await openBrowser(link, { width: 390, height: 844, phone: true });

await step('three comments, still to send', async () => {
	await comment(page, 'h1', 'Use our logo here');
	await comment(page, '.map', 'Make the map shorter');
	await comment(page, '#pay', 'Show the total on this button');
	must('Send 3 in the app', (await page.textContent(sendButton)).trim() === 'Send 3 comments');
	await b.waitForSelector(sendButton);
	must('Send 3 in the browser', (await b.textContent(sendButton)).trim() === 'Send 3 comments');
	await shot(page, 'app-1-new');
	await shot(phone, 'phone-1-new');
	return (await pins(page)).join(' · ');
});
await step('half written in the browser: the app says so, and it stays', async () => {
	await begin(b, 'li:nth-child(2)', 'Put the cold brew fir');
	await page.waitForSelector('text=1 unfinished');
	await shot(page, 'app-2-unfinished');
	const pressed = Date.now();
	await page.click(sendButton);
	await until(
		'gray in the browser',
		async () => (await pins(b)).filter((one) => one.startsWith('sent')).length === 3,
	);
	console.log(`    sent in the app, gray in the browser after ${Date.now() - pressed} ms`);
	must('within a second', Date.now() - pressed < 1000);
	await page.waitForSelector('text=1 is still unfinished');
	await until('sent', () => kept().every((one) => one.sent));
	must(
		'the browser still has its words',
		(await b.inputValue('textarea')) === 'Put the cold brew fir',
	);
	await page.waitForSelector('text=Claude Code is on it');
	await shot(page, 'app-3-sent');
	return (await pins(page)).join(' · ');
});
await step('what the agent got', async () => {
	const [ask] = await until('asked', () => asks()[0] && asks());
	console.log(ask.text);
	must('three pictures', ask.pictures.length === 3);
	must('none of them in its folder', ask.cwd.join() === 'index.html');
	return ask.pictures.map((one) => statSync(one).size).join(', ');
});
await step('version 2: each says what was done, in all three', async () => {
	const began = Date.now();
	await page.waitForSelector('#comments');
	const took = Date.now() - began;
	await b.keyboard.press('Escape');
	await phone.waitForSelector('#comments');
	must('one version more', versions() === 2);
	await page.waitForSelector('iframe[title$="version 2"]:not(.waiting)');
	await wait(400);
	await shot(page, 'app-4-back');
	await shot(phone, 'phone-2-back');
	const list = (await page.innerText('#comments')).replace(/\s+/g, ' ');
	must(
		'the message box keeps the keyboard',
		!(await page.evaluate(() => document.activeElement?.id === 'comments')),
	);
	return `${list} (${took} ms) ${(await pins(page)).join(' · ')}`;
});
await step('before and after, in place', async () => {
	await page.click('button[aria-label="Before"]');
	await page.waitForSelector('iframe[title$="version 1"]:not(.waiting)');
	await wait(300);
	await shot(page, 'app-5-before');
	await page.click('button[aria-label="Before"]');
	await page.waitForSelector('iframe[title$="version 2"]:not(.waiting)');
	const box = await page.locator('button[aria-label="Before"]').boundingBox();
	return `its button is at ${Math.round(box.x)}`;
});
await step('a comment clicked in the chat shows where it was', async () => {
	await page.click('section[aria-label^="3 comments"] li:nth-child(3) button');
	await page.waitForSelector('iframe[title$="version 1"]:not(.waiting)');
	await page.waitForSelector('section[aria-label="Comment"]');
	await wait(300);
	await shot(page, 'app-6-pointed');
	return (await page.innerText('section[aria-label="Comment"]')).replace(/\s+/g, ' ');
});
await step('close what is done, undo, and close again', async () => {
	await page.keyboard.press('Escape');
	await page.click('button[aria-label="Before"]');
	await page.waitForSelector('iframe[title$="version 2"]:not(.waiting)');
	await page.click('button[aria-controls="comments"]');
	await page.click('text=Close 2 done');
	await page.waitForSelector('text=2 comments closed');
	await shot(page, 'app-7-closed');
	await page.click('text=Undo');
	await until('back', async () => (await pins(page)).length === 3);
	await page.click('text=Close 2 done');
	await until(
		'gone in the browser too',
		async () => !(await pins(b)).some((one) => one.startsWith('done')),
	);
	return (await pins(page)).join(' · ');
});
await step('a closed one, clicked in the chat, can be reopened', async () => {
	await page.click('section[aria-label^="3 comments"] li:nth-child(2) button');
	await page.waitForSelector('iframe[title$="version 1"]:not(.waiting)');
	await page.click('section[aria-label="Comment"] >> text=Reopen');
	await page.waitForSelector('textarea[aria-label="Your comment"]');
	await wait(200);
	await shot(page, 'app-8-reopened');
	await page.fill('textarea[aria-label="Your comment"]', 'Make the map shorter still');
	await page.keyboard.press('Enter');
	await until('new again', () =>
		kept().some((one) => one.words === 'Make the map shorter still' && !one.sent && !one.closed),
	);
	return (await pins(page)).join(' · ');
});
await step('dark, and narrow', async () => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.click('button[aria-label="Before"]');
	await page.waitForSelector('iframe[title$="version 2"]:not(.waiting)');
	await page.click('button[aria-controls="comments"]');
	await wait(300);
	await shot(page, 'app-9-dark');
	await a.app.evaluate(({ BrowserWindow }) =>
		BrowserWindow.getAllWindows()[0].setContentSize(720, 700),
	);
	await wait(500);
	await shot(page, 'app-10-narrow');
	return page.$eval('.tools', (one) => `${one.scrollWidth} of ${one.clientWidth} wide`);
});
await a.quit();
await end();
