// Brings a notice up as it comes for someone: a comment is sent, and nothing or not all comes of it.
import { writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { middle } from './app.ts';

/** What the stand-in does goes by these words. */
export const words = {
	long: 'Make the prices bigger in all three, at length. A has none, B has none, limit at C.',
	longer: 'Make the prices bigger in all three, at great length. A has none, B has none, limit at C.',
	short: 'This stops at its limit',
	same: 'Make the prices bigger in A alone, though A has none',
	signedOut: 'Say when it’s ready',
};
/** From then on nobody is signed in to it. */
export const signOut = (data: string) => writeFileSync(`${data}.heard.out`, '');
const field = (page: Page) => page.getByRole('textbox', { name: 'Your comment', exact: true });
/** The notice, as it was drawn before and as it is now. */
export const notice = (page: Page) => page.locator('.banner, [role="status"].z-2');

export async function comment(page: Page, says: string) {
	const { x, y } = await middle(page, '#change');
	if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) await page.touchscreen.tap(x, y);
	else {
		await page.mouse.move(x - 3, y);
		await page.mouse.click(x, y);
	}
	await field(page).waitFor();
	await page.waitForTimeout(500);
	await field(page).fill(says);
	await field(page).press('Enter');
	await field(page).waitFor({ state: 'detached' });
}
export async function fail(page: Page, says: string) {
	await comment(page, says);
	await page.mouse.move(2, 2);
	await notice(page).waitFor({ timeout: 25_000 });
	await page.waitForTimeout(500);
}
