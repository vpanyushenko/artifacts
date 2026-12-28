// Whether Chromium scrolls to a caret that goes up out of sight: in the app, and on a bare page nested the same way.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { fill, inside, middle, open, out, quit, run } from './app.ts';

const lines = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `Line ${n} of eight`).join('\n');
const at = (page: Page) => page.evaluate(() => {
	const area = document.querySelector<HTMLTextAreaElement>('textarea[aria-label^="Your"]');
	if (!area) return 'no field';
	const found: string[] = [];
	for (let one: Element | null = area; one; one = one.parentElement) if (one.scrollHeight > one.clientHeight + 1 || one.scrollTop) found.push(`${one.className.toString().slice(0, 14) || one.tagName} ${Math.round(one.scrollTop)}/${one.scrollHeight - one.clientHeight}`);
	return `caret ${area.value.slice(0, area.selectionStart).split('\n').length}, ${document.hasFocus() ? 'focused' : 'NOT FOCUSED'}; ${found.join(' | ')}`;
});
async function goUp(page: Page, name: string) {
	const say = async (when: string) => console.log(`${name}: ${when}: ${await at(page)}`);
	await say('at the end');
	for (let n = 1; n <= 6; n++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(120); await say(`up ${n}`); }
	await page.keyboard.type('x'); await page.waitForTimeout(150); await say('typed x');
	await page.keyboard.insertText(' and'); await page.waitForTimeout(150); await say('inserted');
	await page.keyboard.press('Control+End'); await page.waitForTimeout(150); await say('to the end');
	await page.keyboard.press('Control+Home'); await page.waitForTimeout(150); await say('to the start');
}
const bare = (how: { hidden: boolean; same: boolean; fixed: boolean }) => `<!doctype html><style>body{margin:0;font:14px/20px sans-serif}
.box{${how.fixed ? 'position:fixed;top:40px;left:20px;' : ''}width:300px;max-height:130px;overflow-y:auto}
.lines{display:grid;grid-template-columns:minmax(0,1fr);max-height:112px;overflow:auto}
.same,.in{grid-area:1/1}.same{visibility:hidden;white-space:pre-wrap;padding:4px 0}
textarea{display:block;box-sizing:border-box;width:100%;border:0;padding:4px 0;font:inherit;resize:none;height:${how.same ? '100%' : '168px'};${how.hidden ? 'overflow:hidden' : ''}}</style>
<div class=box><div class=lines>${how.same ? `<div class=same>${lines}</div>` : ''}<div class=in><textarea aria-label="Your bare">${lines}</textarea></div></div><p>After it</p></div>`;
for (const channel of [undefined, 'chromium']) {
	const browser = await chromium.launch(channel ? { channel } : {});
	const by = `${channel ?? 'shell'} ${browser.version()}`;
	for (const how of [{ hidden: true, same: true, fixed: true }, { hidden: false, same: true, fixed: true }, { hidden: true, same: false, fixed: false }]) {
		const page = await browser.newPage();
		await page.setContent(bare(how));
		await page.locator('textarea').evaluate((node) => { const its = node as HTMLTextAreaElement; its.focus({ preventScroll: true }); its.setSelectionRange(1e6, 1e6); const box = its.closest('.lines'); if (box) box.scrollTop = 1e6; });
		await goUp(page, `bare, ${by}, ${JSON.stringify(how)}`);
		await page.close();
	}
	await browser.close();
}
const data = join(out, 'data-caret');
mkdirSync(data, { recursive: true });
fill(data, 'one');
writeFileSync(join(data, 'server.json'), JSON.stringify({ told: true }));
const app = await run('one', { data, isFilled: true });
const page = await open(app, '/', { viewport: { width: 1280, height: 800 } });
await inside(page).locator('h1').first().waitFor();
await page.waitForTimeout(500);
const { x, y } = await middle(page, 'li:nth-child(2) h2');
await page.mouse.move(x - 3, y);
await page.mouse.click(x, y);
await page.getByRole('textbox', { name: /^Your/ }).fill(lines);
await page.waitForTimeout(400);
await goUp(page, 'the app');
await app.stop();
await quit();
