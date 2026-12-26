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

/** Every screen `bun run shots` pictures, by the name its pictures take. */
export const screens: Record<string, Screen> = {
	home: { path: '/' },
	commenting: { path: '/', ready: comment },
	browser: { path: '/open/order' },
	'browser-commenting': { path: '/open/order', ready: comment },
};
