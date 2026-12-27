// The script added to each prototype's page as it's served. It goes in as the text of these
// functions, so there's nothing to build: Bun and Vite have both taken their types out by now.
import { runFrame } from './frame.ts';
import type { Scrolls } from './messages.ts';
import { makeParts } from './parts.ts';
import { type Marked, putPage, type TakenPage, takePage } from './picture.ts';
import { shutWaysOut } from './shut.ts';
import { standStill } from './still.ts';
import { watchZooming } from './zooming.ts';

const given = `(${makeParts})(), ${takePage}, ${watchZooming}`;
const frameScript = `(${shutWaysOut})();(${runFrame})(${given});`;

/** Text inside a script element can't hold what would end it. */
const inScript = (text: string) => text.replace(/<(?=[!/])/g, '\\x3C');

/** After the doctype, where a script runs before any of the page's own. */
export function addScript(html: string, script: string, nonce?: string) {
	const [start = ''] = html.match(/^(?:\s|<!--[\s\S]*?-->)*<!doctype[^>]*>/i) ?? [];
	const tag = nonce ? `<script nonce="${nonce}">` : '<script>';
	return `${start}${tag}${inScript(script)}</script>${html.slice(start.length)}`;
}

/** Without the shadows written in its HTML, which nothing could see into (shut.ts). */
const withoutShadows = (html: string) => html.replace(/shadowrootmode/gi, 'data-shadow');

export const addFrameScript = (html: string) => addScript(withoutShadows(html), frameScript);

/** The same page in a window of its own, for its picture: at rest, and scrolled as `scrolls` has it. */
export const stillPage = (html: string, scrolls: Scrolls) =>
	addScript(
		withoutShadows(html),
		`(${standStill})(${JSON.stringify(scrolls)});(${shutWaysOut})();(${runFrame})(${given}, true);`,
	);

/** A page that stands as `page` was taken, for its picture, and runs only what `nonce` lets it. */
export function pageToDraw(
	{ html, quirks, states, sheets }: TakenPage,
	mark: Marked,
	nonce: string,
) {
	const given = [states, sheets, mark].map((one) => JSON.stringify(one)).join(', ');
	return addScript(`${quirks ? '' : '<!doctype html>'}${html}`, `(${putPage})(${given});`, nonce);
}
