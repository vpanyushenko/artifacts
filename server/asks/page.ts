// The page that lays what an agent made side by side: a column for each ask, a row for each size.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Checked } from '../../src/lib/guide/check.ts';
import { kinds } from '../../src/lib/guide/report.ts';
import { type Size, sizes } from '../../src/lib/view/sizes.ts';

export type Result = {
	id: string;
	name: string;
	ask: string;
	/** How long it took, as 3:12. */
	took?: string;
	/** What the agent said it made. */
	said?: string;
	/** The page it made, looked over. Nothing when it made none, or hasn't yet. */
	checked?: Checked;
	/** Why there's none, or why its agent didn't put it right. */
	problem?: string;
};

const safe = (text: string) =>
	text.replace(/[&<>"]/g, (one) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[one] ?? '&quot;');

const style = `
	:root { color-scheme: light dark; --line: light-dark(#dcdce0, #3a3a40); --muted: light-dark(#5f5f68, #a5a5ae); --behind: light-dark(#f4f4f6, #1b1b1e); }
	* { box-sizing: border-box; }
	body { margin: 0; padding: 24px; background: light-dark(#fff, #131314); font: 14px / 1.45 system-ui, sans-serif; }
	h1 { margin: 0 0 20px; font-size: 20px; }
	h2 { position: sticky; left: 0; width: max-content; margin: 28px 0 10px; font-size: 15px; }
	h3 { margin: 0 0 4px; font-size: 14px; }
	p { margin: 0; color: var(--muted); font-size: 13px; }
	.all { overflow-x: auto; }
	.row { display: grid; grid-template-columns: repeat(var(--count), minmax(230px, 1fr)); gap: 18px; min-width: calc(var(--count) * 248px - 18px); max-width: calc(var(--count) * 418px - 18px); }
	.screens { overflow-y: auto; border: 1px solid var(--line); border-radius: 8px; background: var(--behind); }
	.screens img { display: block; width: 100%; }
	.screens img + img { border-top: 1px solid var(--line); }
	.none { display: grid; place-items: center; padding: 16px; text-align: center; }
	ul { margin: 8px 0 0; padding-left: 18px; font-size: 12px; overflow-wrap: anywhere; }
	:focus-visible { outline: 2px solid #2f6fed; outline-offset: 2px; }
`;

function cell({ id, name, checked, problem }: Result, size: Size) {
	const { name: device, width, height } = sizes[size];
	const box = `style="aspect-ratio: ${width} / ${height}"`;
	const pictures = checked?.pictures.filter((one) => one.size === size) ?? [];
	const images = pictures.map(
		({ screen, of }) =>
			`<img src="pictures/${id}-${size}-${screen}.png" alt="${safe(name)}, ${device.toLowerCase()}, screen ${screen} of ${of}">`,
	);
	const found = checked?.findings.filter((one) => one.sizes.includes(size)) ?? [];
	const list = found
		.slice(0, 5)
		.map(({ kind, what }) => `<li>${safe(kinds[kind])}: ${safe(what)}</li>`);
	if (found.length > 5) list.push(`<li>And ${found.length - 5} more</li>`);
	// What went wrong with one that was made is said at its head.
	const none = checked ? 'No picture could be taken.' : (problem ?? 'Still to come');
	const screens = images.length
		? `<div class="screens" tabindex="0" role="group" aria-label="${safe(name)}, ${device.toLowerCase()}" ${box}>${images.join('')}</div>`
		: `<div class="screens none" ${box}><p>${safe(none)}</p></div>`;
	return `<div>${screens}${list.length ? `<ul>${list.join('')}</ul>` : ''}</div>`;
}

/** Writes it into `folder` with its pictures, and gives its path. */
export async function writePage(folder: string, agent: string, results: Result[]) {
	await mkdir(join(folder, 'pictures'), { recursive: true });
	for (const { id, checked } of results) {
		for (const { size, screen, png } of checked?.pictures ?? []) {
			await writeFile(join(folder, 'pictures', `${id}-${size}-${screen}.png`), png);
		}
	}
	const heads = results.map(({ name, ask, took, said, checked, problem }) => {
		const lines = [safe(ask), said && `“${safe(said)}”`, checked && problem && safe(problem)];
		const about = lines.map((line) => line && `<p>${line}</p>`).filter(Boolean);
		return `<div><h3>${safe(name)}${took ? ` · ${took}` : ''}</h3>${about.join('')}</div>`;
	});
	const rows = (Object.keys(sizes) as Size[]).map(
		(size) =>
			`<section aria-labelledby="${size}"><h2 id="${size}">${sizes[size].name}</h2><div class="row">${results.map((one) => cell(one, size)).join('')}</div></section>`,
	);
	const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>What ${safe(agent)} made</title>
<style>${style}</style>
</head>
<body style="--count: ${results.length}">
<h1>What ${safe(agent)} made</h1>
<div class="all"><div class="row">${heads.join('')}</div>${rows.join('')}</div>
</body>
</html>
`;
	const path = join(folder, 'index.html');
	await writeFile(path, page);
	return path;
}
