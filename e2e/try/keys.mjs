// @ts-nocheck
// biome-ignore-all lint: temporary, and gone before this merges
// Temporary: where the focus goes once a button that goes away is pressed, before the change and after.
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { chromium } from '@playwright/test';
import { serve, until, wait } from './serve.mjs';

const browser = await chromium.launch();
const env = { PATH: `${join(import.meta.dirname, 'bin')}${delimiter}${process.env.PATH}` };

async function play(name, cwd) {
	const lines = [name];
	const app = await serve(join(tmpdir(), name), env, cwd);
	const make = async (page, ask) => {
		const { says } = await app.post('/chat/ask', { ask, agent: 'claude' });
		const chat = await app.follow(says.id);
		await until('version 1', () => chat.turns[0]?.state === 'done', 30);
		return { id: says.id, chat };
	};
	const pages = await Promise.all(
		['light', 'dark'].map(async (colorScheme) => {
			const context = await browser.newContext({
				viewport: { width: 1280, height: 800 },
				deviceScaleFactor: 2,
				colorScheme,
				reducedMotion: 'reduce',
			});
			return context.newPage();
		}),
	);
	const [page, dark] = pages;
	for (const one of pages)
		one.on('pageerror', (error) => lines.push(`  PAGE ERROR ${error.message}`));
	const where = (one = page) =>
		one.evaluate(() => {
			const at = document.activeElement;
			const words = (at?.getAttribute('aria-label') ?? at?.innerText ?? '').replace(/\s+/g, ' ');
			return at === document.body
				? 'NOWHERE'
				: `${words.slice(0, 40)}, ring=${at.matches(':focus-visible')}`;
		});
	const say = async (what) => lines.push(`  ${what}: ${await where()}`);
	/** Moves there by Tab alone, as a person does. */
	const tabTo = async (one, words, back = false) => {
		for (let i = 0; i < 40; i++) {
			await one.keyboard.press(back ? 'Shift+Tab' : 'Tab');
			if ((await where(one)).startsWith(words)) return;
		}
		lines.push(`  (never got to ${words})`);
	};
	const picture = async (one, called) => {
		const whole = (await one.screenshot({ type: 'jpeg', quality: 84 })).toString('base64');
		for (let at = 0; at < whole.length; at += 4000)
			console.log(`PIC ${called} ${whole.slice(at, at + 4000)}`);
	};

	const { id, chat } = await make(page, 'A page that splits the bill');
	await app.post(`/chat/ask/${id}`, { ask: 'Greener', agent: 'claude' });
	await until('version 2', () => chat.turns[1]?.state === 'done', 30);
	for (const one of pages) {
		await one.goto(app.link);
		await one.locator('iframe').waitFor();
		await wait(800);
		await one.keyboard.press('Shift+Tab');
	}
	const older = async (one) => {
		await tabTo(one, 'Version: version 2', true);
		for (const key of ['Enter', 'ArrowDown', 'Enter']) {
			await one.keyboard.press(key);
			await wait(250);
		}
		await wait(600);
	};
	await older(page);
	await say('version 1 opened by keys');
	await tabTo(page, 'Back to version');
	await page.keyboard.press('Enter');
	await wait(800);
	await say('Back to version 2, by Enter');
	await picture(page, `${name}-light`);
	await older(dark);
	await tabTo(dark, 'Back to version');
	await dark.keyboard.press('Space');
	await wait(800);
	lines.push(`  Back to version 2, by Space: ${await where(dark)}`);
	await picture(dark, `${name}-dark`);
	await dark.context().close();
	await page.keyboard.press('Enter');
	await wait(300);
	lines.push(
		`  Enter after that opens: ${await page
			.locator(':popover-open')
			.getAttribute('aria-label')
			.catch(() => 'nothing')}`,
	);
	await page.keyboard.press('Escape');
	await page
		.locator('header')
		.getByRole('button', { name: /^Version:/ })
		.click();
	await page.getByRole('menuitemradio', { name: /^Version 1\b/ }).click();
	await wait(700);
	await page.getByRole('button', { name: /^Back to version/ }).click();
	await wait(700);
	await say('Back to version 2, by mouse');

	const type = async (words) => {
		await page.focus('textarea');
		await page.keyboard.type(words);
		await page.keyboard.press('Enter');
		await wait(900);
	};
	await type('Bluer, very slow');
	await type('One that waits');
	await type('Another that waits');
	await tabTo(page, 'Stop', true);
	await page.keyboard.press('Enter');
	await wait(100);
	await say('Stop, by Enter, at once');
	await until('the stop', () => chat.turns[2]?.state === 'stopped', 15);
	await wait(500);
	await say('and once it has stopped');
	await page.focus('textarea');
	await tabTo(page, 'Take back', true);
	await page.keyboard.press('Enter');
	await wait(600);
	await say('Take back');
	await page.focus('textarea');
	await tabTo(page, 'Send now', true);
	await page.keyboard.press('Enter');
	await wait(600);
	await say('Send now');
	await until('version 3', () => !chat.turns.some((one) => /waiting|working/.test(one.state)), 30);
	await wait(500);
	await page.focus('textarea');
	await tabTo(page, 'Ask again', true);
	await page.keyboard.press('Enter');
	await wait(600);
	await say('Ask again');
	await page.keyboard.type('typed on');
	lines.push(
		`  the message box then holds: ${JSON.stringify(await page.locator('textarea').first().inputValue())}`,
	);
	lines.push(`  turns: ${chat.turns.map((one) => `${one.ask} (${one.state})`).join(', ')}`);
	await page.context().close();
	await app.stop();
	console.log(lines.join('\n'));
}

await Promise.all([play('before', '../before'), play('after', '.')]);
await browser.close();
process.exit();
