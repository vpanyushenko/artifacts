import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { screens } from './screens.ts';

const folder = process.env.SHOTS_DIR ?? 'shots';
const widths = {
	desktop: { viewport: { width: 1280, height: 800 } },
	narrow: { viewport: { width: 720, height: 800 } },
	tablet: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
	phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
	'small-phone': { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true },
};

for (const [screen, { path, ready }] of Object.entries(screens)) {
	for (const [width, size] of Object.entries(widths)) {
		for (const colorScheme of ['light', 'dark'] as const) {
			const picture = join(folder, `${screen}-${width}-${colorScheme}.png`);
			test.describe(() => {
				test.use({
					...size,
					colorScheme,
					deviceScaleFactor: 2,
					contextOptions: { reducedMotion: 'reduce' },
				});
				test(picture, async ({ page }) => {
					const answer = await page.goto(path);
					expect(answer?.status(), `what ${path} answers`).toBe(200);
					// What comes through the live feed, a prototype's own page included.
					await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
					await ready?.(page);
					await page.screenshot({ path: picture, fullPage: true, animations: 'disabled' });
				});
			});
		}
	}
}
