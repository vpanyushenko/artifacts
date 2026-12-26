// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
// What the agent is told, message by message, and what comes back wrong.
import {
	asks,
	closeList,
	comment,
	end,
	isQuiet,
	kept,
	mode,
	must,
	openApp,
	openBrowser,
	pins,
	sendButton,
	step,
	until,
	versions,
	wait,
} from './kit.mjs';

mode({ ms: 1200 });
const a = await openApp();
const { page } = a;
const b = await openBrowser(await a.link());
const find = (words) => kept().find((one) => one.words === words);
const pinOf = (where, words) => where.click(`.markup > button[aria-label$=": ${words}"]`);
const rest = (count) =>
	until(`${count} asked, and done`, () => asks().length === count && isQuiet(), 20_000);
const told = () => asks().at(-1).text;

await step('changed and deleted while the agent is at it', async () => {
	mode({ ms: 9000 });
	await comment(page, '.map', 'Make the map shorter');
	await comment(page, '#pay', 'Show the total on this button');
	await comment(page, 'h1', 'Use our logo here');
	await b.waitForSelector(sendButton);
	const pressed = Date.now();
	await b.click(sendButton);
	await page.waitForSelector('section[aria-label^="3 comments"]');
	await until('gray in the app', async () =>
		(await pins(page)).every((one) => one.startsWith('sent')),
	);
	console.log(
		`    sent in the browser, in the app's chat and on its pins after ${Date.now() - pressed} ms`,
	);
	must('within a second', Date.now() - pressed < 1000);
	await until('asked', () => asks().length === 1);
	await pinOf(page, 'Make the map shorter');
	await page.click('button.words');
	await page.fill('textarea[aria-label="Your comment"]', 'Make the map taller');
	await page.keyboard.press('Enter');
	await until('changed', () => find('Make the map taller'));
	must('it is to send again', !find('Make the map taller').sent);
	await page.waitForSelector('text=Send 1 comment');
	await pinOf(b, 'Use our logo here');
	await b.click('button[aria-label="Edit or delete"]');
	await b.click('role=menuitem[name="Delete"]');
	await until('deleted', () => find('Use our logo here').deleted);
	await rest(1);
	return JSON.stringify(
		kept().map(({ words, answer, sent }) => [words, answer?.says, Boolean(sent)]),
	);
});
await step('the next turn, asked in the chat, is told both', async () => {
	mode({ ms: 1000 });
	await closeList(page);
	await page.fill('textarea[aria-label^="Message"]', 'And make the title green');
	await page.keyboard.press('Enter');
	await rest(2);
	console.log(told());
	must('the change', told().includes('"before": "Make the map shorter"'));
	must('the delete, to undo', /"said": "Use our logo here"[\s\S]*"undo": true/.test(told()));
	const deleted = find('Use our logo here');
	must('the deleted one owes nothing now', !deleted.heard && !deleted.sent);
	return (await page.innerText('article:last-child')).replace(/\s+/g, ' ');
});
await step('it is told once', async () => {
	await closeList(page);
	await page.fill('textarea[aria-label^="Message"]', 'Thanks');
	await page.keyboard.press('Enter');
	await rest(3);
	must('nothing of comments', !/They (sent|deleted)/.test(told()));
});
for (const how of ['none', 'bad', 'stray']) {
	await step(`answers.json: ${how}`, async () => {
		const count = asks().length;
		mode({ ms: 600, how });
		await closeList(page);
		await comment(page, 'li:nth-child(1)', `With ${how} said of it`);
		await page.click(sendButton);
		await rest(count + 1);
		const one = find(`With ${how} said of it`);
		must('it stays as sent', one.sent && !one.answer);
		must('no error', !(await page.$('[role=alert]')));
		await page.click(`.markup > button[aria-label$="said of it"] >> nth=-1`);
		await page.waitForSelector('section[aria-label="Comment"] >> text=Close');
		await page.click('section[aria-label="Comment"] >> text=Close');
		await until('closed', () => find(`With ${how} said of it`).closed);
	});
}
await step('answers alone make no version', async () => {
	const [count, before] = [asks().length, versions()];
	mode({ ms: 600, how: 'only' });
	await page.keyboard.press('Escape');
	await comment(page, 'li:nth-child(2)', 'Is this one cold?');
	await page.click(sendButton);
	await rest(count + 1);
	must('no version', versions() === before);
	must(
		'an answer',
		find('Is this one cold?').answer?.done === true && !find('Is this one cold?').answer.version,
	);
	return `${before} versions`;
});
await step('sent with an older version open, it starts from that one', async () => {
	const count = asks().length;
	mode({ ms: 600 });
	await closeList(page);
	await page.click('header >> role=button[name=/^Version/]');
	await page.click('role=menuitemradio[name=/^Version 1/]');
	await page.waitForSelector('iframe[title$="version 1"]:not(.waiting)');
	await comment(page, '#change', 'Say Edit');
	must('only this one', /Send 1/.test(await page.textContent(sendButton)));
	await page.click(sendButton);
	await rest(count + 1);
	const says = told().match(/\(index\.html is[^)]*\)/)[0];
	must('from version 1', /version 1 again/.test(says));
	await page.waitForSelector(`iframe[title$="version ${versions()}"]:not(.waiting)`);
	return says.slice(0, 90);
});
await step('Codex gets the same, pictures too', async () => {
	const count = asks().length;
	await closeList(page);
	await page.click('role=button[name=/^Agent/]');
	await page.click('role=menuitemradio[name=/^Codex/]');
	await comment(page, 'li:nth-child(3)', 'Warm it');
	await page.click(sendButton);
	await until('asked', () => asks().length === count + 1);
	await until('answered', () => find('Warm it').answer, 20_000);
	const { agent, pictures } = asks().at(-1);
	must('Codex, with a picture', agent === 'codex' && pictures.length === 1);
	return told().includes('What was said here before') ? 'with what it missed' : 'NOTHING OF BEFORE';
});
await a.quit();
await end();
