// Takes a picture of a page in a window that never shows: a comment's, of the page as it was, or a step's.
import type { Draw } from '../src/lib/core/drawing.ts';
import { hiddenWindow } from './hidden.ts';

/** A page this slow to draw has something wrong with it. */
const longest = 15_000;

/** Draws pages of the server at `origin`. */
export async function drawPage(
	origin: string,
	{ path, width, height, area, still }: Parameters<Draw>[0],
): Promise<string> {
	const scale = still?.scale ?? 2;
	const window = hiddenWindow({ width, height, scale, only: `${origin}/drawing/` });
	const { webContents } = window;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const setStill = async (dark: boolean) => {
		// Nothing it's asked is answered before there's a page in the window.
		await window.loadURL('about:blank');
		webContents.debugger.attach();
		await webContents.debugger.sendCommand('Emulation.setEmulatedMedia', {
			features: [
				{ name: 'prefers-reduced-motion', value: 'reduce' },
				{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' },
			],
		});
	};
	try {
		const late = new Promise<never>((_, failed) => {
			timer = setTimeout(() => failed(new Error('The page took too long to draw.')), longest);
		});
		const drawn = async () => {
			if (still) await setStill(still.dark);
			await window.loadURL(`${origin}${path}`);
			const isDrawn = await webContents.executeJavaScript('window.drawn');
			// One that sent itself elsewhere left the browser's own error in its place.
			if (still && !isDrawn) throw new Error('The page went elsewhere.');
			const picture = await webContents.capturePage(area);
			return (still ? picture.toJPEG(85) : picture.toPNG()).toString('base64');
		};
		const drawing = drawn();
		// Closing its window ends what it waits for, once nobody listens.
		drawing.catch(() => {});
		return await Promise.race([drawing, late]);
	} finally {
		clearTimeout(timer);
		window.destroy();
	}
}
