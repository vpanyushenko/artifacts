// Takes a comment's picture: the page as it was, drawn in a window that never shows.
import { BrowserWindow, session } from 'electron';
import type { Draw } from '../src/lib/core/drawing.ts';

/** A page this slow to draw has something wrong with it. */
const longest = 15_000;

/** Draws pages of the server at `origin`. */
export async function drawPage(
	origin: string,
	{ path, width, height, area }: Parameters<Draw>[0],
): Promise<string> {
	const apart = session.fromPartition('drawings');
	apart.webRequest.onBeforeRequest(({ url }, answer) => {
		answer({ cancel: !/^(data|blob):/.test(url) && !url.startsWith(`${origin}/drawing/`) });
	});
	const window = new BrowserWindow({
		width,
		height,
		show: false,
		frame: false,
		// A desktop's height is more than some Macs have.
		enableLargerThanScreen: true,
		webPreferences: {
			offscreen: { deviceScaleFactor: 2 },
			contextIsolation: true,
			nodeIntegration: false,
			sandbox: true,
			session: apart,
		},
	});
	const { webContents } = window;
	webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
	webContents.on('will-navigate', (event) => event.preventDefault());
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
