// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
// Temporary: what only shows with marking up and the chat both there, with stand-ins for the agents.
import { cpSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { chromium } from '@playwright/test';
import { serve, until, wait } from './serve.mjs';

const say = (...words) => console.log(...words);
const data = join(tmpdir(), 'merged');
const app = await serve(data, {
	PATH: `${join(import.meta.dirname, 'bin')}${delimiter}${process.env.PATH}`,
});
const browser = await chromium.launch();

async function open(
	{ link } = app,
	{ width = 1280, height = 800, dark = false, touch = false } = {},
) {
	const context = await browser.newContext({
		viewport: { width, height },
		colorScheme: dark ? 'dark' : 'light',
		deviceScaleFactor: 2,
		reducedMotion: 'reduce',
		...(touch && { isMobile: true, hasTouch: true }),
	});
	const page = await context.newPage();
	page.on('pageerror', (error) => say('  PAGE ERROR', error.message));
	page.on(
		'console',
		(one) => one.type() === 'error' && say('  console:', one.text().slice(0, 200)),
	);
	await page.goto(link);
	await page.locator('iframe, .none').first().waitFor();
	await wait(700);
	return page;
}
async function picture(page, name) {
	const whole = (await page.screenshot({ type: 'jpeg', quality: 84 })).toString('base64');
	for (let at = 0; at < whole.length; at += 4000) say(`PIC ${name} ${whole.slice(at, at + 4000)}`);
}
const state = (page) =>
	page.evaluate(() => {
		const all = (selector) => [...document.querySelectorAll(selector)];
		const [tool] = all('fieldset');
		return JSON.stringify({
			title: document.title,
			tools: [...(tool?.querySelectorAll('input') ?? [])]
				.map((one) => `${one.value}${one.checked ? '*' : ''}${one.disabled ? ' off' : ''}`)
				.join(' '),
			hint: tool?.querySelectorAll('label')[1]?.title,
			glass: all('.glass').length,
			count: all('.list[aria-controls]')[0]?.innerText.trim(),
			pins: all('.markup > button').map((one) => one.getAttribute('aria-label')),
			open: all('.markup > section').map(
				(one) => one.querySelector('textarea')?.value ?? one.innerText.replace(/\s+/g, ' '),
			),
			says: all('[role=alert], .stage [role=status]')
				.map((one) => one.textContent)
				.join(''),
			focus:
				document.activeElement?.getAttribute('aria-label')?.slice(0, 30) ??
				document.activeElement?.innerText?.slice(0, 20) ??
				document.activeElement?.localName,
			shown: all('iframe').map((one) => one.title),
		});
	});
const look = async (page, what) => say(`  ${what}: ${await state(page)}`);
const kept = (id) => {
	const file = join(data, 'prototypes', id, 'comments.json');
	const all = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
	return JSON.stringify(
		all.map(({ words, version, deleted }) => `${words} (v${version}${deleted ? ', deleted' : ''})`),
	);
};
async function at(page, name) {
	const button = page
		.frameLocator('iframe:not(.waiting)')
		.getByRole('button', { name, exact: true });
	const { x, y, width, height } = await button.boundingBox();
	return [x + width / 2, y + height / 2];
}
const press = async (page, name) => {
	await page.mouse.click(...(await at(page, name)));
	await page.locator('.markup textarea').waitFor({ timeout: 5000 });
};
const comment = async (page, name, words) => {
	await press(page, name);
	await page.fill('.markup textarea', words);
	await page.keyboard.press('Enter');
	await wait(700);
};
const menu = (page, name) =>
	page.locator('header').getByRole('button', { name: new RegExp(`^${name}:`) });
const pick = async (page, name, row) => {
	await menu(page, name).click();
	await page.getByRole('menuitemradio', { name: row }).click();
	await wait(900);
};
const byKeys = async (page, name, ...keys) => {
	await menu(page, name).focus();
	for (const key of ['Enter', ...keys]) {
		await page.keyboard.press(key);
		await wait(250);
	}
	await wait(700);
};
async function part(name, does) {
	say(`\n${name}`);
	try {
		await does();
	} catch (error) {
		say('  WENT WRONG:', error.message.split('\n').slice(0, 6).join(' | '));
	}
}

const bill = 'a-page-that-splits-the-bill-slow';
const page = await open();
let chat;

await part('17. While a draft shows', async () => {
	await pick(page, 'Prototype', /^New$/);
	await page.fill('textarea', 'A page that splits the bill, slow');
	await page.keyboard.press('Enter');
	await until('the draft', () => page.locator('iframe').count(), 40);
	chat = await app.follow(bill);
	await wait(600);
	await look(page, 'the draft');
	await page.evaluate(() => document.activeElement.blur());
	await page.keyboard.press('d');
	await page.keyboard.press('c');
	await look(page, 'after D and C');
	const field = page.frameLocator('iframe').locator('#bill');
	await field.fill('120');
	say('  the draft can be used: its bill is', await field.inputValue());
	const others = await Promise.all([
		open(app, { dark: true }),
		open(app, { width: 720 }),
		open(app, { width: 390, height: 844, touch: true }),
	]);
	await picture(page, 'draft-1280');
	for (const [index, name] of ['draft-dark-1280', 'draft-720', 'draft-390'].entries()) {
		await picture(others[index], name);
		await others[index].context().close();
	}
	await page.focus('textarea');
	await until('version 1', () => chat.turns[0]?.state === 'done', 60);
	await wait(1200);
	await look(page, 'version 1 is ready');
});

await part('18. An older version shows its own comments', async () => {
	await comment(page, '3', 'Show how many people');
	await look(page, 'one on version 1');
	await app.post(`/chat/ask/${bill}`, { ask: 'Make it greener', agent: 'claude' });
	await until('version 2', () => chat.turns[1]?.state === 'done', 40);
	await wait(1200);
	await look(page, 'version 2');
	await comment(page, '18%', 'Let me type my own tip');
	await look(page, 'one more, on version 2');
	await picture(page, 'newest-1280');
	await pick(page, 'Version', /^Version 1\b/);
	await look(page, 'version 1 opened');
	await picture(page, 'older-1280');
	await page.locator('.list[aria-controls]').click();
	await wait(300);
	say('  its list:', (await page.locator('#comments').innerText()).replace(/\s+/g, ' '));
	await page.keyboard.press('Escape');
	for (let i = 0; i < 4; i++) {
		await page.getByRole('button', { name: /^Back to version/ }).click();
		await wait(350);
		await pick(page, 'Version', /^Version 1\b/);
	}
	await look(page, 'back and forth 4 times');
	const [dark, phone] = await Promise.all([
		open(app, { dark: true }),
		open(app, { width: 390, height: 844, touch: true }),
	]);
	for (const [one, name] of [
		[dark, 'older-dark-1280'],
		[phone, 'older-390'],
	]) {
		await pick(one, 'Version', /^Version 1\b/);
		await picture(one, name);
		await one.context().close();
	}
	await page.getByRole('button', { name: /^Back to version/ }).click();
	await wait(900);
	await look(page, 'back on version 2');
});

await part('A comment half written when the version changes', async () => {
	await press(page, '15%');
	await page.keyboard.type('Half written, by mouse');
	await pick(page, 'Version', /^Version 1\b/);
	await look(page, 'version 1 picked by mouse');
	say('  kept:', kept(bill));
	await page.getByRole('button', { name: /^Back to version/ }).click();
	await wait(700);
	await press(page, '20%');
	await page.keyboard.type('Half written, by keys');
	await byKeys(page, 'Version', 'Escape');
	await look(page, 'the menu opened and closed with Escape');
	await byKeys(page, 'Version', 'ArrowDown', 'Enter');
	await look(page, 'version 1 picked by keys');
	say('  kept:', kept(bill));
	await page.getByRole('button', { name: /^Back to version/ }).click();
	await wait(700);
	await press(page, '5');
	await page.keyboard.type('Written as version 3 arrives');
	await app.post(`/chat/ask/${bill}`, { ask: 'Greener still', agent: 'codex' });
	await until('version 3', () => chat.turns[2]?.state === 'done', 40);
	await wait(1200);
	await look(page, 'version 3 arrived');
	await page.locator('.markup textarea').press('Enter');
	await wait(700);
	say('  kept:', kept(bill));
});

await part('Undo from another version', async () => {
	await page.getByRole('button', { name: /^Comment 2:/ }).click();
	await page.getByRole('button', { name: 'Edit or delete' }).click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await wait(600);
	await look(page, 'one of version 2 deleted');
	await byKeys(page, 'Version', 'End', 'Enter');
	await look(page, 'version 1 opened');
	await page.evaluate(() => document.activeElement.blur());
	await page.keyboard.press('Control+z');
	await wait(800);
	await look(page, 'after undo there');
	say('  kept:', kept(bill));
	await page.getByRole('button', { name: /^Back to version/ }).click();
	await wait(700);
});

await part('24. Another prototype opened while a comment is written', async () => {
	await press(page, '2');
	await page.keyboard.type('Half written, then the order page');
	await pick(page, 'Prototype', /Version 1,/);
	await look(page, 'the order page, picked by mouse');
	say('  kept on the bill:', kept(bill), 'on the order:', kept('order'));
	await page.mouse.click(...(await at(page, 'Check out')));
	await page.locator('.markup textarea').waitFor();
	await page.keyboard.type('On the order, then the bill by keys');
	await byKeys(page, 'Prototype', 'End', 'ArrowUp', 'Enter');
	await look(page, 'the bill, picked by keys');
	say('  kept on the bill:', kept(bill), 'on the order:', kept('order'));
	await press(page, '4');
	await page.keyboard.type('Half written, then New');
	await pick(page, 'Prototype', /^New$/);
	await look(page, 'New');
	say('  kept on the bill:', kept(bill));
});

await part('A first turn stopped', async () => {
	await page.fill('textarea', 'Another one, slow');
	await page.keyboard.press('Enter');
	await until('its draft', () => page.locator('iframe').count(), 40);
	await page.getByRole('button', { name: 'Stop' }).click();
	await wait(1500);
	await look(page, 'stopped');
	say(
		'  right half:',
		(
			await page
				.locator('.none')
				.innerText()
				.catch(() => 'a page')
		).replace(/\s+/g, ' '),
	);
});

await part('Before: main, on the same prototypes', async () => {
	const then = join(tmpdir(), 'before');
	cpSync(data, then, {
		recursive: true,
		filter: (from) => !/another-one-slow|\/order$/.test(from),
	});
	const main = await serve(then, {}, '../before');
	await picture(await open(main), 'before-1280');
	await picture(await open(main, { dark: true }), 'before-dark-1280');
	await picture(await open(main, { width: 720 }), 'before-720');
	await picture(await open(main, { width: 390, height: 844, touch: true }), 'before-390');
	await main.stop();
});

await browser.close();
await app.stop();
process.exit();
