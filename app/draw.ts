// Takes a comment's picture: the page as it was, drawn in a window that never shows.
import type { Draw } from '../src/lib/core/drawing.ts';
import { hiddenWindow } from './hidden.ts';

/** A page this slow to draw has something wrong with it. */
const longest = 15_000;

/** Draws pages of the server at `origin`. */
export async function drawPage(
	origin: string,
	{ path, width, height, area }: Parameters<Draw>[0],
): Promise<string> {
	const window = hiddenWindow({ width, height, scale: 2, only: `${origin}/drawing/` });
	const { webContents } = window;
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const late = new Promise<never>((_, failed) => {
			timer = setTimeout(() => failed(new Error('The page took too long to draw.')), longest);
		});
		const drawn = async () => {
			await window.loadURL(`${origin}${path}`);
			await webContents.executeJavaScript('window.drawn');
			return (await webContents.capturePage(area)).toPNG().toString('base64');
		};
		return await Promise.race([drawn(), late]);
	} finally {
		clearTimeout(timer);
		window.destroy();
	}
}
