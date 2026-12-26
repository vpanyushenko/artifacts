// The row at every width: whether it wraps, meets or sticks out, how tall each control is, and what's named.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { all, type Kind, open, openB, out, quit, run } from './app.ts';
import { filled } from './more.ts';
mkdirSync(join(out, 'failed'), { recursive: true });
const read = (page: Page) => page.evaluate(() => {
	const row = document.querySelector('.tools') as HTMLElement; const its = row.getBoundingClientRect(); const round = (value: number) => Math.round(value * 10) / 10;
	const boxes = [...row.querySelectorAll('[role="tablist"], button:not([role="tab"]), a')].filter((one) => !one.closest('[data-tg-popover-surface]')).map((one) => ({ name: (one.getAttribute('aria-label') ?? one.textContent ?? '').trim().slice(0, 14), at: one.getBoundingClientRect(), says: (one as HTMLElement).innerText?.trim().replace(/\s+/g, ' ') })).filter(({ at }) => at.width);
	const meets = boxes.flatMap((a, at) => boxes.slice(at + 1).filter((b) => a.at.left < b.at.right - 0.5 && b.at.left < a.at.right - 0.5 && a.at.top < b.at.bottom - 0.5 && b.at.top < a.at.bottom - 0.5).map((b) => `${a.name}/${b.name}`));
	return { wide: round(its.width), rows: new Set(boxes.map(({ at }) => Math.round(at.top / 8))).size, height: Math.round(its.height), over: boxes.filter(({ at }) => at.right > its.right + 0.5 || at.left < its.left - 0.5).map((one) => one.name), meets, tall: [...new Set(boxes.map(({ at }) => Math.round(at.height)))], names: boxes.map(({ name, says, at }) => `${name}${says && !name.includes('ll comm') ? `[${says}]` : ''} ${round(at.width)}`).join(' · '), named: ['Comment', 'History', 'Phone'].filter((one) => boxes.some(({ says }) => says?.includes(one))).join('+') };
});
const wrong: string[] = []; const said: string[] = [];
const jobs = (['one', 'three', 'many'] as Kind[]).flatMap((kind) => [['/', false], ['/open/order', false], ['/open/order', true]].map(([path, touch]) => ({ kind, path: path as string, touch: touch as boolean })));
await all(jobs.map(({ kind, path, touch }) => async () => {
	const app = kind === 'one' ? await run('one') : await filled(kind, { A: 2, B: 12, C: 11 }); const page = await open(app, path, { viewport: { width: 1700, height: 700 }, hasTouch: touch, isMobile: touch }); const who = `${kind}, ${path === '/' ? 'app' : 'browser'}${touch ? ', touch' : ''}`;
	if (kind !== 'one') await openB(page); await page.waitForTimeout(500); let last = '';
	for (let width = 1700; width >= 640; width -= 20) {
		await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(70); const now = await read(page); const bad = [now.over.length && `out: ${now.over}`, now.meets.length && `meets: ${now.meets}`, now.tall.join() !== (touch ? '44' : '36') && `heights ${now.tall}`, now.rows > 2 && `${now.rows} rows`].filter(Boolean); if (bad.length) { wrong.push(`${who} at ${width} (${now.wide}): ${bad.join('; ')}`); if (wrong.length < 6) await page.screenshot({ path: join(out, 'failed', `${who.replace(/\W+/g, '-')}-${width}.png`) }); }
		const is = `${now.rows} row${now.rows > 1 ? 's' : ''}, ${now.named || 'no names'}`; if (is !== last) said.push(`${who}: from ${now.wide} down, ${is} · ${now.names}`); last = is;
	}
	await page.context().close(); await app.stop();
}), 5);
console.log(said.sort().join('\n')); console.log(wrong.length ? `\nWrong:\n${wrong.join('\n')}` : '\nNothing meets, wraps or sticks out'); process.exitCode = wrong.length ? 1 : 0; await quit();
