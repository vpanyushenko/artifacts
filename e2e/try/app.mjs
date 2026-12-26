// @ts-nocheck
// Temporary: starts the real app with no window on the screen.
import { join } from 'node:path';
import { _electron } from '@playwright/test';
import { wait } from './driver.mjs';

export async function openApp(data) {
	const app = await _electron.launch({
		args: ['.'],
		env: { ...process.env, ARTIFACTS_DATA: data, ARTIFACTS_HEADLESS: '1' },
	});
	const said = [];
	app.process().stdout.on('data', (part) => said.push(String(part)));
	const page = await app.firstWindow();
	page.setDefaultTimeout(8000);
	await page.waitForSelector('iframe', { timeout: 60_000 });
	return {
		app,
		page,
		said: () => said.join(''),
		/** Presses the button, and gives the link the browser would get. */
		async link() {
			const before = said.join('').length;
			await page.click('a[aria-label="Open in your browser"]');
			for (let turn = 0; turn < 100; turn++) {
				const found = said
					.join('')
					.slice(before)
					.match(/opened (\S+)/)?.[1];
				if (found) return found;
				await wait(50);
			}
			throw new Error('It opened nothing.');
		},
		quit: () =>
			app
				.evaluate(({ app }) => app.quit())
				.catch(() => undefined)
				.then(() => wait(1500)),
	};
}
export const folderOf = (data, id = 'order') => join(data, 'prototypes', id);
