// What's opened by the keyboard over a half-written comment, and what lies over and under a comment.
import type { Locator, Page } from '@playwright/test';
import { button, type Kind } from './app.ts';
import { cards } from './hands.ts';

const radios = (page: Page) => page.getByRole('menuitemradio');
type Over = { opens: (page: Page) => Locator; shows: (page: Page) => Locator; kind?: Kind };
export const byKeys: Record<string, Over> = {
	Size: { opens: (page) => button(page, /^Size: /), shows: radios },
	'the versions': { opens: (page) => button(page, /^Version: /), shows: radios, kind: 'nine' },
	'the prototypes': { opens: (page) => button(page, /^Prototype: /), shows: radios },
	'the agents': { opens: (page) => button(page, /^Agent: /), shows: radios },
	'the phone’s code': { opens: (page) => button(page, /^Open on a phone/), shows: (page) => page.getByRole('dialog', { name: 'Open on a phone' }) },
	History: { opens: (page) => page.locator('[data-history]').first(), shows: cards },
};
export async function openByKeys(page: Page, { opens, shows }: Over) {
	await opens(page).evaluate((node) => (node as HTMLElement).focus());
	await page.keyboard.press('Enter');
	await shows(page).first().waitFor();
	await page.waitForTimeout(600);
}
/** What of the view lies under what's open, where they meet, and what lies over it. */
export const around = (popover: Locator) => popover.evaluate((node) => {
	const { left, top, right, bottom } = node.getBoundingClientRect();
	const [under, over] = [new Set<string>(), new Set<string>()];
	const nameOf = (one: Element) => {
		if (one.closest('.banner')) return 'the notice';
		const pressed = one.closest('button');
		if (pressed && !pressed.closest('.banner')) return pressed.getAttribute('aria-label') ?? pressed.innerText;
		return one.closest('#comments') ? 'the list' : '';
	};
	for (let y = top + 6; y < bottom - 6; y += 4) for (let x = left + 6; x < right - 6; x += 4) {
		const all = document.elementsFromPoint(x, y);
		const at = all.findIndex((one) => node.contains(one));
		if (at < 0) { over.add(`nothing of it at ${Math.round(x)}, ${Math.round(y)}`); continue; }
		for (const one of all.slice(0, at)) over.add(nameOf(one) || one.className.toString().slice(0, 40) || one.nodeName);
		for (const one of all.slice(at)) if (!node.contains(one) && nameOf(one)) under.add(nameOf(one));
	}
	return { under: [...under], over: [...over] };
});
