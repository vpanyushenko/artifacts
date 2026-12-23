import { expect, test } from '@playwright/test';

test('says there are no prototypes yet', async ({ page }) => {
	const problems: string[] = [];
	page.on('pageerror', (error) => problems.push(error.message));
	page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));

	await page.goto('/', { waitUntil: 'networkidle' });

	await expect(page).toHaveTitle('artifacts');
	await expect(page.getByRole('banner')).toHaveText('artifacts');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('No prototypes yet');
	expect(problems).toEqual([]);
});

test('follows the system between light and dark', async ({ page }) => {
	const background = () =>
		page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/');
	expect(await background()).toBe('rgb(255, 255, 255)');

	await page.emulateMedia({ colorScheme: 'dark' });
	expect(await background()).toBe('rgb(19, 19, 20)');
});

test('shows where the keyboard is, and not after a click', async ({ page }) => {
	await page.goto('/');
	const home = page.getByRole('link', { name: 'artifacts' });

	await page.keyboard.press('Tab');
	await expect(home).toBeFocused();
	await expect(home).toHaveCSS('outline-style', 'solid');

	await home.click();
	await expect(home).toHaveCSS('outline-style', 'none');
});

test('stays still when the system asks for less motion', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/');
	// Anything that moves, whichever screen it's on.
	const seconds = await page.evaluate(() => {
		document.body.style.transition = 'opacity 1s';
		document.body.style.animation = 'spin 1s infinite';
		const style = getComputedStyle(document.body);
		return [style.transitionDuration, style.animationDuration].map(Number.parseFloat);
	});
	expect(Math.max(...seconds)).toBeLessThan(0.001);
});

test('fits a small phone', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 568 });
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('takes a form sent from its own page', async ({ request, baseURL }) => {
	// SvelteKit answers 403 when it takes the page for another site. 405: the page has no form yet.
	const answer = await request.post('/', { form: { a: 'b' }, headers: { origin: baseURL ?? '' } });
	expect(answer.status()).toBe(405);
});

test('refuses a form sent from another site', async ({ request }) => {
	const headers = { origin: 'http://other.example' };
	const answer = await request.post('/', { form: { a: 'b' }, headers });
	expect(answer.status()).toBe(403);
});

test('a wrong address says so, and leads back', async ({ page }) => {
	const answer = await page.goto('/nothing-here');
	expect(answer?.status()).toBe(404);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText("There's no page here");
	await page.getByRole('link', { name: 'your prototypes' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('No prototypes yet');
});
