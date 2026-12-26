// The row of tools as an agent is at work, at every width, with one, three and seven versions, up to v12.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { isSafari, letter, middle, open, out, quit } from './app.ts';
import { drawn, filled } from './more.ts';

mkdirSync(join(out, 'shots'), { recursive: true });
let wrong = 0; const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
for (const [kind, steps] of [['one', { A: 12 }], ['three', { A: 11, B: 12, C: 10 }], ['many', { A: 11, B: 12, C: 10 }]] as const) for (const touch of [true, false]) {
	const app = await filled(kind, steps); const page = await open(app, '/open/order?version=B', { viewport: { width: 390, height: 844 }, ...(touch && { hasTouch: true, isMobile: !isSafari }), deviceScaleFactor: 2 });
	// Its own comments go as it opens, or are asked for: either way someone's at it for a while.
	await page.evaluate(async () => { await fetch('/going', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ told: true }) }); await fetch('/chat/ask/order', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ask: 'Very slowly, three versions', agent: 'claude' }) }); });
	await page.getByText(/is on it|\bOn it\b/).first().waitFor({ timeout: 9000 }); const said: string[] = []; const bad: string[] = [];
	for (let width = 320; width <= 1700; width += width < 700 ? 6 : 30) {
		await page.setViewportSize({ width, height: 844 }); await sleep(70); const now = await drawn(page); const label = `${width}: ${now.reads}${now.rest && ` [${now.rest}]`}${now.two ? ' two rows' : ''} ${now.height}`;
		if (now.over || now.meets || now.uneven || now.dot < 0) bad.push(`${label} ${now.over ? 'sticks out ' : ''}${now.meets ? 'meets ' : ''}${now.uneven ? 'uneven ' : ''}${now.dot < 0 ? `dot ${now.dot}` : ''}`);
		if ([320, 362, 392, 500, 638, 730, 820, 1000, 1300, 1690].includes(width)) said.push(label);
		if (width === 362 || width === 392) await page.screenshot({ path: join(out, 'shots', `row-${kind}-${touch ? 'touch' : 'mouse'}-${width}.png`) });
	}
	const isOn = await page.getByText(/is on it|\bOn it\b/).count(); if (bad.length) wrong += 1; console.log(`${bad.length ? 'WRONG' : 'ok   '} ${kind}, ${touch ? 'touch' : 'mouse'}, at work to the end: ${isOn > 0}\n      ${(bad.length ? bad.slice(0, 20) : said).join('\n      ')}`);
	await page.context().close(); await app.stop();
}
void letter; void middle; console.log(wrong ? `\n${wrong} went wrong` : '\nAll as it should be'); process.exitCode = wrong ? 1 : 0; await quit();
