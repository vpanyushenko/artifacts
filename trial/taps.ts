// Whether Chrome gives a click for a tap that follows a stroke by its own driver, on the code before and after, and how long after.
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { choice, middle, open, out, quit, run, widths } from './app.ts';
void join; void out;
for (const [side, code] of [['before', '../before'], ['after', '.']] as const) for (const wait of [0, 400, 1200]) for (const slow of [false, true]) {
	const app = await run('one', { code }); const page: Page = await open(app, '/open/order', { ...widths.phone }); await page.waitForTimeout(300); if (side === 'before') await choice(page, 'Draw').tap();
	await page.evaluate(() => { for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'pointerdown', 'pointerup', 'pointercancel', 'click']) addEventListener(type, (event) => { const on = event.target as HTMLElement; const its = window as never as { seen: string[] }; if (type !== 'touchmove') (its.seen ??= []).push(`${type}@${(on.closest?.('button')?.getAttribute('aria-label') ?? on.className ?? on.tagName).toString().slice(0, 12)}`); }, true); });
	const { x, y } = await middle(page, 'h1'); const tool = await page.context().newCDPSession(page); const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) => tool.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
	await send('touchStart', { x: x - 40, y }); for (let by = -30; by <= 50; by += 10) { await send('touchMove', { x: x + by, y: y + Math.sin(by) * 12 }); if (slow) await page.waitForTimeout(30); } if (slow) await page.waitForTimeout(200); await send('touchEnd');
	await page.getByRole('textbox', { name: 'Your comment' }).waitFor(); await page.waitForTimeout(200 + wait); const no = page.getByRole('button', { name: /^Cancel/ }); const at = await no.boundingBox(); if (at) { await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2); } await page.waitForTimeout(500);
	const seen = await page.evaluate(() => (window as never as { seen: string[] }).seen.join(' ')); const isOpen = await page.getByRole('textbox', { name: 'Your comment' }).count(); if (isOpen && at) { await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2); await page.waitForTimeout(400); } console.log(`${side}, ${slow ? 'slow' : 'fast'} stroke, tapped ${wait + 200} ms later: ${isOpen ? 'STILL OPEN' : 'closed'}${isOpen ? `, a second tap: ${(await page.getByRole('textbox', { name: 'Your comment' }).count()) ? 'still open' : 'closed'}` : ''} · ${seen}`);
	await page.context().close(); await app.stop();
}
await quit();
