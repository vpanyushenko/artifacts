import type { Page } from '@playwright/test';

type Screen = {
	path: string;
	/** Gets it ready for its picture. What it saves would show in the others, so it saves nothing. */
	ready?: (page: Page) => Promise<void>;
};

async function comment(page: Page) {
	// Words are kept as they're typed.
	await page.route('**/unsent', (route) => route.abort());
	const button = page.frameLocator('iframe').getByRole('button', { name: 'Check out' });
	const at = await button.boundingBox();
	if (!at) throw new Error('The sample has no Check out.');
	await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
	await page.getByRole('textbox', { name: 'Your comment' }).fill('Show the total on this button');
}

/** Zoomed in on the button, with a comment on it. A phone zooms by itself, so it stays as it is there. */
async function zoomIn(page: Page) {
	const button = page.frameLocator('iframe').getByRole('button', { name: 'Check out' });
	const at = await button.boundingBox();
	if (!at) throw new Error('The sample has no Check out.');
	await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
	await page.keyboard.down('Control');
	for (let turn = 0; turn < 4; turn++) await page.mouse.wheel(0, -20);
	await page.keyboard.up('Control');
	await comment(page);
}

/** As if phones were let in: really doing it would show in the others, with a code of its own each time. */
async function letPhonesIn(page: Page) {
	const keys = { key: 'k'.repeat(32), signing: 's'.repeat(22) };
	const now = { is: 'on', origin: 'http://192.168.1.23:54455', ...keys, count: 0 };
	await page.route('**/phones', (route) =>
		route.fulfill({
			contentType: 'text/event-stream',
			body: `retry: 60000\ndata: ${JSON.stringify(now)}\n\n`,
		}),
	);
	await page.reload();
	await page.getByRole('button', { name: 'Open on a phone' }).click();
	await page.getByRole('img', { name: 'A code for your phone’s camera' }).waitFor();
}

/** Every screen `bun run shots` pictures, by the name its pictures take. */
export const screens: Record<string, Screen> = {
	home: { path: '/' },
	commenting: { path: '/', ready: comment },
	zoomed: { path: '/', ready: zoomIn },
	'on-a-phone': { path: '/', ready: letPhonesIn },
	browser: { path: '/open/order' },
	'browser-commenting': { path: '/open/order', ready: comment },
};
