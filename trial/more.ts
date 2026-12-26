// A prototype with as many steps as asked for, on top of what app.ts fills in.
import { mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { fill, type Kind, letter, out, type Running, run } from './app.ts';
import { bigger, pageOf } from './pages.ts';

const asks: [string, string][] = [
	['Put the total on the button', 'The button says “Check out, $10.00” now, and follows what you add.'],
	['Make the photos taller, but keep two rows on a phone', 'The photos are 40 px taller. Two rows still fit on a phone, as the names moved up beside the prices.'],
	['Show how long the walk is', 'The walk stands under the name: 4 minutes on foot.'],
	['Say what’s sold out', 'Banana bread is gray and says “Back tomorrow”.'],
	['Less green', 'Green is on the button alone now.'],
];
const hour = 3_600_000;

/** Adds steps to each version until it has as many as `steps` says. */
export function grow(data: string, steps: Record<string, number>) {
	const folder = join(data, 'prototypes/order');
	const chat = JSON.parse(readFileSync(join(folder, 'chat.json'), 'utf8'));
	for (const [version, to] of Object.entries(steps)) {
		const have = version === 'B' || !steps.B ? 3 : 1;
		for (let step = have + 1; step <= to; step++) {
			const file = join(folder, 'versions', version === 'A' ? '' : version, `${step}.html`);
			mkdirSync(join(file, '..'), { recursive: true });
			writeFileSync(file, pageOf(version, `${bigger}/* ${step} */`));
			const ago = (to - step) * 0.7 * hour + 4 * 60_000;
			utimesSync(file, (Date.now() - ago) / 1000, (Date.now() - ago) / 1000);
			const [ask, said] = asks[step % asks.length] ?? ['', ''];
			chat.turns.push({ id: `turn-${version}-${step}`, agent: 'claude', state: 'done', ask, said: [said], on: { version, step: step - 1 }, made: [{ version, step, said: 1 }], began: Date.now() - ago });
		}
	}
	writeFileSync(join(folder, 'chat.json'), JSON.stringify(chat));
}

let count = 0;
export async function filled(kind: Kind, steps: Record<string, number> = {}, { code, change }: { code?: string; change?: (folder: string) => void } = {}): Promise<Running> {
	count += 1;
	const data = join(out, `data-more-${count}`);
	mkdirSync(data, { recursive: true });
	fill(data, kind);
	grow(data, steps);
	change?.(join(data, 'prototypes/order'));
	return run(kind, { code, data, isFilled: true });
}

/** What this browser saw last of each version, before its page opens. */
export const saw = (page: Page, steps: Record<string, number>) => page.addInitScript((text) => { if (window === top && !sessionStorage.getItem('put')) { sessionStorage.setItem('put', '1'); localStorage.setItem('artifacts-seen:order', text); } }, JSON.stringify(steps));

/** What stands beside a letter, its color and weight. */
export const tail = (page: Page, one: string) => letter(page, one).evaluate((node) => {
	const its = node.querySelector('span > span:nth-child(2)'); if (!its) return { text: '', look: 'none', weight: '' };
	const { color, fontWeight } = getComputedStyle(its); const [r = 0, , b = 0] = (color.match(/[\d.]+/g) ?? []).map(Number);
	return { text: its.textContent?.trim() ?? '', look: b - r > (b > 1 ? 60 : 0.2) ? 'blue' : 'gray', weight: fontWeight };
});
/** The switch as it reads: `A v2* | B v3 | C`, with a star at what's blue. */
export const reads = async (page: Page) => {
	const all = await page.locator('fieldset[aria-label="Version"]').getByRole('tab').evaluateAll((ones) => ones.map((one) => (one.getAttribute('aria-label') ?? '').replace(/^Version ([A-Z]+).*/, '$1')));
	return (await Promise.all(all.map(async (one) => { const { text, look } = await tail(page, one); return `${one}${text && ` ${text}`}${look === 'blue' ? '*' : ''}`; }))).join(' | ');
};
