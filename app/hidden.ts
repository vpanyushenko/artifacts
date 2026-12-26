// Windows that never show, for drawing a page of the server's.
import { BrowserWindow, session } from 'electron';

type Setting = {
	width: number;
	height: number;
	/** How many of a picture's pixels a CSS pixel takes, across. */
	scale: number;
	/** What the addresses it may load start with. */
	only: string;
};

/** Opens one with a session of its own, which holds no key and loads nothing but `only`. */
export function hiddenWindow({ width, height, scale, only }: Setting) {
	const apart = session.fromPartition(only);
	apart.setPermissionRequestHandler((_, __, answer) => answer(false));
	apart.setPermissionCheckHandler(() => false);
	apart.webRequest.onBeforeRequest(({ url }, answer) => {
		answer({ cancel: !/^(data|blob):/.test(url) && !url.startsWith(only) });
	});
	const window = new BrowserWindow({
		width,
		height,
		show: false,
		frame: false,
		// A desktop's height is more than some Macs have.
		enableLargerThanScreen: true,
		webPreferences: {
			offscreen: { deviceScaleFactor: scale },
			contextIsolation: true,
			nodeIntegration: false,
			sandbox: true,
			session: apart,
		},
	});
	const { webContents } = window;
	webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
	webContents.on('will-navigate', (event) => event.preventDefault());
	webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
	return window;
}
