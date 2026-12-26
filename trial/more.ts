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
	const its = node.querySelector('span.flex > div:not(.hidden), span > span:nth-child(2)'); if (!its) return { text: '', look: 'none', weight: '' };
	const { color, fontWeight } = getComputedStyle(its); const [r = 0, , b = 0] = (color.match(/[\d.]+/g) ?? []).map(Number);
	return { text: its.textContent?.trim() ?? '', look: b - r > (b > 1 ? 60 : 0.2) ? 'blue' : 'gray', weight: fontWeight };
});
/** The tools as they're drawn: whether they wrap, meet or stick out, how far each dot is from what's written, and what's at each label's side. */
export const drawn = (page: Page) => page.evaluate(() => {
	const row = document.querySelector('.tools') as HTMLElement; const round = (value: number) => Math.round(value * 10) / 10;
	const all = [...row.querySelectorAll('[role="tablist"], button:not([role="tab"]), a, p[role="status"]')].filter((one) => !one.closest('[data-tg-popover-surface]')).map((one) => one.getBoundingClientRect()).filter((at) => at.width);
	const meets = all.some((a, at) => all.some((b, other) => other > at && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5));
	const pen = document.createElement('canvas').getContext('2d')!;
	const tabs = [...row.querySelectorAll('fieldset[aria-label="Version"] [role="tab"]')].map((tab) => {
		const at = tab.getBoundingClientRect(); const dot = tab.querySelector('[aria-hidden="true"] > .rounded-full')?.getBoundingClientRect();
		// Each word as its ink stands: from the top of its capitals to its line.
		const words = [...(tab.querySelector('span.flex')?.querySelectorAll('span') ?? [])].map((part) => {
			const range = document.createRange(); range.selectNodeContents(part); const box = range.getBoundingClientRect(); const { fontWeight, fontSize, fontFamily } = getComputedStyle(part);
			pen.font = `${fontWeight} ${fontSize} ${fontFamily}`; const ink = pen.measureText((part.textContent ?? '').trim()); const line = box.top + ink.fontBoundingBoxAscent;
			return { left: box.left, right: box.right, top: line - ink.actualBoundingBoxAscent, bottom: line };
		});
		for (const chip of tab.querySelectorAll('span.flex > div')) { const box = chip.getBoundingClientRect(); if (box.width) words.push({ left: box.left, right: box.right, top: box.top, bottom: box.bottom }); }
		const middle = dot && { x: (dot.left + dot.right) / 2, y: (dot.top + dot.bottom) / 2 }; const far = dot && middle && Math.min(...words.map((word) => Math.hypot(Math.max(word.left - middle.x, middle.x - word.right, 0), Math.max(word.top - middle.y, middle.y - word.bottom, 0)))) - dot.width / 2;
		return { text: `${tab.textContent?.trim().replace(/\s+/g, ' ')}${dot ? '•' : ''}`, far, side: Math.min(...words.map((word) => Math.min(word.left - at.left, at.right - word.right))), width: round(at.width) };
	});
	const uneven = [...row.querySelectorAll('[role="tablist"]')].some((list) => new Set([...list.querySelectorAll('[role="tab"]')].map((tab) => Math.round(tab.getBoundingClientRect().width * 10))).size > 1);
	const named = (what: RegExp) => [...row.querySelectorAll('button')].find((one) => what.test(one.getAttribute('aria-label') ?? ''))?.innerText.trim();
	return { two: row.classList.contains('two'), height: row.offsetHeight, over: Math.max(...all.map((at) => at.right)) > row.getBoundingClientRect().right + 0.5 || Math.min(...all.map((at) => at.left)) < row.getBoundingClientRect().left - 0.5, meets, uneven, wide: round(row.getBoundingClientRect().width),
		reads: tabs.map((one) => one.text).join('|'), rest: named(/^(More versions|Version: )/) ?? '', each: tabs[0]?.width ?? 0, dot: round(Math.min(99, ...tabs.map((one) => one.far ?? 99))), side: tabs.length ? round(Math.min(...tabs.map((one) => one.side))) : 99, send: named(/^Send/) ?? '' };
});
/** The switch as it reads: `A v2* | B v3 | C`, with a star at what's blue. */
export const reads = async (page: Page) => {
	const all = await page.locator('fieldset[aria-label="Version"]').getByRole('tab').evaluateAll((ones) => ones.map((one) => (one.getAttribute('aria-label') ?? '').replace(/^Version ([A-Z]+).*/, '$1')));
	return (await Promise.all(all.map(async (one) => { const { text, look } = await tail(page, one); return `${one}${text && ` ${text}`}${look === 'blue' ? '*' : ''}`; }))).join(' | ');
};
