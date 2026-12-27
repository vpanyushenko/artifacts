// What a hand does to open an older step and the comments' list, on a desktop and on a phone.
import type { Locator, Page } from '@playwright/test';
import { button } from './app.ts';

const isTouch = (page: Page) => page.evaluate(() => matchMedia('(pointer: coarse)').matches);
const press = async (page: Page, what: Locator) => { await what.waitFor(); if (await isTouch(page)) { await page.waitForTimeout(250); await what.tap(); } else await what.click(); };
const until = async (page: Page, what: string, is: () => Promise<unknown>, most = 80) => { for (let at = 0; at < most; at++) { if (await is().catch(() => false)) return; await page.waitForTimeout(100); } throw new Error(`Not so: ${what}`); };
/** The one round button over a phone's prototype, and what it opens. */
export const round = (page: Page) => page.locator('.place button');
export const panel = (page: Page) => page.getByRole('dialog', { name: 'Tools' });
export const enter = async (page: Page) => { await press(page, round(page)); await panel(page).waitFor(); await page.waitForTimeout(600); };
export const cards = (page: Page) => page.getByRole('listbox');
/** The number of the step that shows. */
export const at = async (page: Page) => Number(/v(\d+)$/.exec((await page.locator('.screen iframe:not([inert])').getAttribute('title')) ?? '')?.[1]);
export async function older(page: Page, to: number) {
	if (await round(page).count()) {
		await enter(page);
		for (let n = await at(page); n > to; n--) { await press(page, panel(page).getByRole('button', { name: 'Back a step' })); await until(page, `v${n - 1} shows`, async () => (await at(page)) === n - 1); }
		await page.keyboard.press('Escape'); await until(page, 'the panel closed', async () => !(await panel(page).count()));
	} else {
		await page.locator('[data-history]').first().click(); await cards(page).waitFor();
		const front = async () => Number(/^v(\d+)/.exec((await page.getByRole('option', { selected: true }).innerText()).trim())?.[1]);
		for (let n = 0; n < 60 && (await front()) !== to; n++) { await cards(page).press((await front()) > to ? 'ArrowLeft' : 'ArrowRight'); await page.waitForTimeout(60); }
		await button(page, `Open v${to}`).click(); await cards(page).waitFor({ state: 'detached' });
	}
	await until(page, `v${to} shows`, async () => (await at(page)) === to); await page.waitForTimeout(400);
}
export async function toList(page: Page) {
	await round(page).or(button(page, /^All comments/)).first().waitFor(); if (await round(page).count()) await enter(page);
	await press(page, button(page, /^All comments/)); await page.locator('#comments').waitFor();
}
