// A part marked with the arrow keys, as D is pressed: on the code before and after.
import { middle, open, quit, run, widths } from './app.ts';
for (const [side, code] of [['before', '../before'], ['after', '.']] as const) for (const mouse of [false, true]) {
	const app = await run('one', { code }); const page = await open(app, '/', { ...widths.desktop }); const label = async () => (await page.locator('.marks em').allInnerTexts()).join() || 'nothing'; await page.waitForTimeout(400);
	if (mouse) { const at = await middle(page, 'li:nth-child(4)'); await page.mouse.move(at.x, at.y); await page.waitForTimeout(300); } await page.locator('.glass').focus(); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(400); const was = await label(); await page.keyboard.press('d'); await page.waitForTimeout(500); const then = await label(); await page.keyboard.press('Enter'); await page.waitForTimeout(700); const opened = await page.getByRole('textbox', { name: 'Your comment' }).count();
	console.log(`${side}, ${mouse ? 'the mouse on the prototype' : 'no mouse'}: ${was}; after D: ${then}; Enter: ${opened ? 'a comment' : 'nothing'}`); await page.context().close(); await app.stop();
}
await quit();
