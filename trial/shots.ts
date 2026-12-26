// What the chat, a browser and a phone say once a message named several versions, before and after.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, button, letter, middle, open, out, quit, run, widths } from './app.ts';
const isBefore = process.env.SIDE === 'before'; if (isBefore) process.env.TRIAL_BEFORE = '1'; const code = isBefore ? '../before' : '.'; mkdirSync(join(out, 'shots'), { recursive: true });
const wrong: string[] = []; const over = async (page: Page) => { await button(page, 'Stop').waitFor({ timeout: 4000 }).catch(() => undefined); for (let at = 0; at < 200 && (await button(page, 'Stop').count()); at++) await page.waitForTimeout(100); };
const scenes: Record<string, { words: string; at: string[]; path?: string }> = {
	reply: { words: 'Make the prices bigger in all three', at: ['desktop', 'narrow', 'wide'] },
	'reply-some': { words: 'Make the prices bigger in all three, C has none', at: ['desktop', 'narrow'] },
	'reply-cut': { words: 'Make the prices bigger in all three, limit at C', at: ['desktop'] },
	notice: { words: 'Make the prices bigger in all three', at: ['phone', 'small', 'tablet', 'desktop'], path: '/open/order?version=B' },
	'notice-some': { words: 'Make the prices bigger in all three, C has none', at: ['phone', 'small'], path: '/open/order?version=B' },
	'notice-nine': { words: 'Make the prices bigger everywhere, C has none, E has none', at: ['phone', 'tablet'], path: '/open/order?version=B' },
	'reply-comments': { words: 'Make the prices bigger in all three, limit at C', at: ['desktop', 'narrow'] },
	'notice-cut': { words: 'Make the prices bigger in all three, limit at C', at: ['phone'], path: '/open/order?version=B' },
};
await all(Object.entries(scenes).flatMap(([name, { words, at, path }]) => at.flatMap((width) => (['light', 'dark'] as const).map((colorScheme) => async () => {
	const app = await run(name === 'notice-nine' ? 'nine' : 'three', { code }); const page = await open(app, path ?? '/', { ...widths[width], colorScheme, deviceScaleFactor: 2, reducedMotion: 'reduce' }); const shot = `${name}-${width}-${colorScheme}`;
	page.on('pageerror', (error) => wrong.push(`${shot}: ${error.message}`));
	try {
		if (path) { await page.waitForTimeout(500); const { x, y } = await middle(page, name === 'notice-nine' ? '#change' : '#pay'); await (widths[width]?.hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)); await page.getByRole('textbox', { name: 'Your comment' }).fill(words); await page.keyboard.press('Enter'); await page.waitForTimeout(400); await (widths[width]?.hasTouch ? button(page, /^Send/).tap() : button(page, /^Send/).click()); await page.waitForTimeout(isBefore ? 2500 : 4000); await page.locator('.view, body').first().waitFor(); }
		else if (name === 'reply-comments') { await letter(page, 'B').click(); await page.waitForTimeout(600); const { x, y } = await middle(page, '#pay'); await page.mouse.click(x, y); await page.getByRole('textbox', { name: 'Your comment' }).fill(words); await page.keyboard.press('Enter'); await page.waitForTimeout(500); await button(page, /^Send 3/).click(); await over(page); await page.mouse.move(5, 5); }
		else { await letter(page, 'B').click(); await page.getByRole('textbox', { name: /^Message to/ }).fill(words); await page.keyboard.press('Enter'); await over(page); }
		await page.waitForTimeout(800);
		if (!path && !isBefore) { const box = await button(page, 'A is now v2').boundingBox(); console.log(`${shot}: ${JSON.stringify(box)}`); }
		if (path && !isBefore) { const its = page.locator('[role="status"]').filter({ has: page.getByRole('button', { name: 'A is now v2' }) }); await its.waitFor({ timeout: 8000 }); console.log(`${shot}: ${JSON.stringify(await its.boundingBox())}`); }
	} catch (error) { wrong.push(`${shot}: ${(error as Error).message.split('\n')[0]}`); }
	await page.screenshot({ path: join(out, 'shots', `${shot}.png`) }); await page.context().close(); await app.stop();
}))), 5);
console.log(wrong.length ? `Went wrong:\n${wrong.join('\n')}` : 'Every scene showed.'); process.exitCode = wrong.length ? 1 : 0; await quit();
