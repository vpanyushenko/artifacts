// Every control in the tools' row and the title's row as it's drawn: its height, corners and words, and each version's place.
import { all, button, letter, open, out, quit, widths } from './app.ts';
import { filled } from './more.ts';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

mkdirSync(join(out, 'failed'), { recursive: true });
const isBefore = process.env.SIDE === 'before'; const code = isBefore ? '../before' : '.';
const every = {
	one: { kind: 'one' }, three: { kind: 'three', steps: { A: 2, B: 3 } }, twelve: { kind: 'three', steps: { A: 12, B: 12, C: 11 } },
	hundred: { kind: 'three', steps: { A: 2, B: 100 } }, many: { kind: 'many', steps: { A: 2, B: 12, D: 4 } }, working: { kind: 'three', works: true },
} as const;
const only = process.env.STATES?.split(',').filter(Boolean) ?? [];
const states = Object.fromEntries(Object.entries(every).filter(([name]) => !only.length || only.includes(name))) as typeof every;
const mouse = (width: number, height = 800) => ({ viewport: { width, height } });
const touch = (width: number, height = 1000) => ({ viewport: { width, height }, hasTouch: true, isMobile: true });
const places: Record<string, [string, object, number]> = {
	'app 1280': ['/', mouse(1280), 36], 'app 1680': ['/', mouse(1680, 1000), 36], 'app 720': ['/', mouse(720), 36], 'app 900': ['/', mouse(900), 36],
	'browser 1280': ['/open/order', mouse(1280), 36], 'browser 1000': ['/open/order', mouse(1000), 36], 'browser 720': ['/open/order', mouse(720), 36], 'browser 400': ['/open/order', mouse(400), 36],
	'tablet 820': ['/open/order', touch(820, 1180), 44], 'tablet 1180': ['/open/order', touch(1180, 820), 44],
	'phone 390': ['/open/order', touch(390, 844), 44], 'phone 360': ['/open/order', touch(360, 740), 44], 'phone 320': ['/open/order', touch(320, 640), 44], 'phone sideways 844': ['/open/order', touch(844, 390), 44],
};
const wrong: string[] = []; const lines: string[] = [];
const servers = new Map(await Promise.all(Object.entries(states).map(async ([name, one]) => [name, await filled(one.kind, 'steps' in one ? one.steps : {}, { code })] as const)));
await all(Object.entries(states).flatMap(([state, one]) => Object.entries(places).map(([place, [path, size, tall]]) => async () => {
	if ('works' in one && !/1280|360|820/.test(place)) return;
	const slow = (folder: string) => { const file = join(folder, 'comments.json'); writeFileSync(file, readFileSync(file, 'utf8').replaceAll('Show the total', 'Very slowly, show the total, very slowly')); };
	const app = 'works' in one ? await filled(one.kind, {}, { code, change: slow }) : servers.get(state); if (!app) return; const name = `${state}, ${place}`;
	const page = await open(app, path, { ...widths.desktop, ...size });
	try {
		if (one.kind !== 'one' && (await letter(page, 'B').count())) { await letter(page, 'B').click(); }
		if ('works' in one) { await button(page, /^Send \d/).click(); await page.getByText(/On it|is on it/).first().waitFor(); }
		await page.waitForTimeout(500);
		const seen = await page.evaluate(() => {
			const round = (value: number) => Math.round(value * 10) / 10;
			const rows = [document.querySelector('.tools'), document.querySelector('header')].map((row) => {
				const all = [...(row?.querySelectorAll('button, a, [role="tablist"], [role="status"]') ?? [])].filter((node) => !node.matches('[role="tab"], [data-tg-popover-surface] *') && node.getBoundingClientRect().width > 0);
				return { controls: all.map((node) => { const { height, right, width } = node.getBoundingClientRect(); const { borderRadius, fontSize } = getComputedStyle(node.querySelector('[role="tab"]') && node.getAttribute('role') !== 'tablist' ? node : node); const words = [...node.querySelectorAll('span')].filter((part) => !part.children.length && part.textContent?.trim() && part.getBoundingClientRect().width > 0).map((part) => getComputedStyle(part).fontSize); return { is: (node.getAttribute('aria-label') ?? node.textContent ?? node.closest('fieldset')?.getAttribute('aria-label') ?? '').trim().slice(0, 24) || (node.closest('fieldset')?.getAttribute('aria-label') ?? '?'), role: node.getAttribute('role') ?? node.tagName, height: round(height), width: round(width), right: round(right), radius: borderRadius, font: [...new Set(words.length ? words : [''])].join('/') }; }), over: row ? row.scrollWidth - row.clientWidth : 0 };
			});
			const tabs = [...document.querySelectorAll('fieldset[aria-label="Version"] [role="tab"]')].map((tab) => {
				const at = tab.getBoundingClientRect(); const label = tab.querySelector('span.flex')?.getBoundingClientRect(); const parts = [...(tab.querySelector('span.flex')?.querySelectorAll('span') ?? [])].map((part) => { const range = document.createRange(); range.selectNodeContents(part); return range.getBoundingClientRect(); });
				const dot = tab.querySelector('[aria-hidden="true"] > .rounded-full')?.getBoundingClientRect();
				const isHit = Boolean(dot && parts.some((part) => dot.left < part.right && dot.right > part.left && dot.top < part.top + 5 && dot.bottom > part.top + 5));
				return { text: tab.textContent?.trim().replace(/\s+/g, ' '), width: round(at.width), side: label ? round(Math.min(label.left - at.left, at.right - label.right)) : 0, dot: dot ? `${round(at.right - dot.right)}` : '', isHit };
			});
			const switches = [...document.querySelectorAll('.tools [role="tablist"]')].map((list) => [...new Set([...list.querySelectorAll('[role="tab"]')].map((tab) => round(tab.getBoundingClientRect().width)))].join('/')); const isOut = [...document.querySelectorAll('.tools [role="tab"]')].some((tab) => { const a = tab.getBoundingClientRect(); const b = tab.closest('[role="tablist"]')!.getBoundingClientRect(); return Math.abs(a.top - b.top - 4) > 0.6 || Math.abs(b.bottom - a.bottom - 4) > 0.6; }); return { rows, tabs, switches, isOut, all: innerWidth, wide: document.documentElement.scrollWidth };
		});
		const [tools, title] = seen.rows; const heights = (row: typeof tools) => [...new Set(row?.controls.map((one) => one.height))];
		const says = (row: typeof tools) => (heights(row).length === 1 ? `${heights(row)[0]} px (${row?.controls.length})` : row?.controls.map((one) => `${one.is} ${one.height}`).join(', '));
		const looks = (row: typeof tools) => `corners ${[...new Set(row?.controls.filter((one) => one.role !== 'status').map((one) => one.radius))].join('/')}, words ${[...new Set(row?.controls.map((one) => one.font).filter(Boolean))].join('/')}`;
		const sides = seen.tabs.map((one) => one.side);
		lines.push(`${name.padEnd(28)} tools ${says(tools)}, ${looks(tools)}; title ${says(title)}${seen.tabs.length ? `; ${seen.tabs.map((one) => `${one.text}${one.dot && '•'}`).join('|')} at ${[...new Set(seen.tabs.map((one) => one.width))].join('/')} px, ${Math.min(...sides)} to spare a side` : ''}; segments ${seen.switches.join(', ')}; ends ${Math.max(...(tools?.controls.map((one) => one.right) ?? []))} of ${seen.all}`); console.log(lines.at(-1));
		const bad = [
			heights(tools).some((height) => Math.abs(height - tall) > 0.1) && `tools are ${says(tools)}`, heights(title).some((height) => Math.abs(height - (tall === 44 ? 44 : 24)) > 0.1) && `the title's row is ${says(title)}`,
			seen.isOut && 'a segment is out of its switch', seen.switches.some((one) => one.includes('/')) && `a switch has ${seen.switches.join(', ')}`, new Set(seen.tabs.map((one) => one.width)).size > 1 && `segments ${seen.tabs.map((one) => one.width)}`, seen.tabs.length && Math.min(...sides) < 1.5 && `a label has ${Math.min(...sides)} px at its side`,
			seen.tabs.some((one) => one.isHit) && 'a dot is on a step', seen.tabs.length > 0 && !seen.tabs.some((one) => one.dot) && 'no dot was found', seen.wide > seen.all && `the window is ${seen.wide} wide`, (tools?.over ?? 0) > 0 && `the row is ${tools?.over} over`, Math.max(...(tools?.controls.map((one) => one.right) ?? [])) > seen.all && 'a control is off the window',
		].filter(Boolean);
		if (bad.length) { wrong.push(`${name}: ${bad.join('; ')}`); await page.screenshot({ path: join(out, 'failed', `${name.replace(/\W+/g, '-')}.png`) }); }
	} catch (error) { wrong.push(`${name}: ${(error as Error).message.split('\n')[0]}`); }
	await page.context().close();
})), 6);
console.log(`${lines.length} measured`); console.log(wrong.length ? `\nWent wrong:\n${wrong.join('\n')}` : '\nAll as it should be'); process.exitCode = wrong.length && !isBefore ? 1 : 0; await quit();
