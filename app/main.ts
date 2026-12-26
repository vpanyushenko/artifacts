// The desktop app: a window on the server's page, and nothing more. What it shows is the server's.
import { join } from 'node:path';
import { app, BrowserWindow, dialog, nativeTheme, session } from 'electron';
import { dataFolder } from '../server/data.ts';
import { type Server, startServer } from './server.ts';

const mac = process.platform === 'darwin';

// Runs with no window on the screen, for a check or a screenshot.
const headless = Boolean(process.env.ARTIFACTS_HEADLESS);
if (headless && mac) app.setActivationPolicy('prohibited');

const data = dataFolder();
app.setPath('userData', join(data, 'window'));

// A second seal under the prototypes' own. The window shows only what this Mac serves, so it looks
// up no names: a name looked up can carry words out by itself.
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND , EXCLUDE 127.0.0.1');

let server: Server | undefined;
let quitting = false;

function openWindow() {
	const window = new BrowserWindow({
		width: 1360,
		height: 860,
		minWidth: 720,
		minHeight: 480,
		show: false,
		backgroundColor: nativeTheme.shouldUseDarkColors ? '#131314' : '#ffffff',
		// On a Mac the page draws its own bar around the window's buttons, which Electron centers in
		// this height. It's the bar's own, in src/routes/TitleBar.svelte.
		...(mac && { titleBarStyle: 'hidden', titleBarOverlay: { height: 38 } }),
		webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
	});
	window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
	// A prototype's own policy can't stop WebRTC, which could carry words out.
	window.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
	if (!headless) {
		window.once('ready-to-show', () => {
			window.show();
			// Else the window itself holds the keyboard, and each time it's hidden and comes back macOS
			// hands it to the page's first control, which lights up as if someone had tabbed to it.
			window.webContents.focus();
		});
	}
	return window;
}

/** Lets the window's pages load from the server at `origin`, and from nowhere else. */
function keepTo(origin: string) {
	session.defaultSession.webRequest.onBeforeRequest(({ url }, answer) => {
		const within = /^(data|blob|devtools):/.test(url) || url.startsWith(`${origin}/`);
		answer({ cancel: !within });
	});
}

/** Shows the server's page. When the server ends under it, offers to start another. */
async function run(window: BrowserWindow) {
	while (!quitting) {
		server = startServer(data);
		const link = await server.link;
		keepTo(new URL(link).origin);
		await window.loadURL(link);
		console.log('ready');
		await server.ended;
		if (quitting) return;
		if (headless) continue;
		const { response } = await dialog.showMessageBox(window, {
			type: 'warning',
			message: 'The prototypes stopped showing',
			detail: 'The part of artifacts that serves them ended. Your prototypes are safe on disk.',
			buttons: ['Start it again', 'Quit'],
			cancelId: 1,
		});
		if (response === 1) return;
	}
}

async function start() {
	const window = openWindow();
	app.on('second-instance', () => {
		if (headless) return;
		if (window.isMinimized()) window.restore();
		// Hidden with ⌘H, the app itself has to come back before its window can.
		if (mac) app.show();
		window.show();
	});
	session.defaultSession.setPermissionRequestHandler((_, __, answer) => answer(false));
	session.defaultSession.setPermissionCheckHandler(() => false);
	try {
		await run(window);
	} catch (error) {
		if (quitting) return;
		const { message } = error as Error;
		if (headless) console.error(`artifacts couldn't start: ${message}`);
		else dialog.showErrorBox("artifacts couldn't start", message);
		return app.exit(1);
	}
	app.quit();
}

app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => {
	quitting = true;
	server?.stop();
});

if (app.requestSingleInstanceLock()) {
	app.whenReady().then(start);
} else {
	console.log('artifacts is open already on this folder, so its window came to the front.');
	app.quit();
}
