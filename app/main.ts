// The desktop app: a window on the server's page, and nothing more. What it shows is the server's.
import { join } from 'node:path';
import { app, BrowserWindow, dialog, nativeTheme, session } from 'electron';
import { dataFolder } from '../server/data.ts';
import { openInBrowser } from './elsewhere.ts';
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
/** The link to its page, once it runs. */
let link = '';
let quitting = false;

function openWindow() {
	const window = new BrowserWindow({
		width: 1360,
		height: 860,
		minWidth: 720,
		minHeight: 480,
		show: false,
		backgroundColor: nativeTheme.shouldUseDarkColors ? '#1b1b1d' : '#ffffff',
		// On a Mac the page draws its own bar around the window's buttons, which Electron centers in
		// this height. It's the bar's own, in src/routes/TitleBar.svelte.
		...(mac && { titleBarStyle: 'hidden', titleBarOverlay: { height: 38 } }),
		webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
	});
	window.webContents.setWindowOpenHandler(({ url }) => {
		openInBrowser(url, link, headless).catch(({ message }: Error) =>
			dialog.showErrorBox("Your browser didn't open", message),
		);
		return { action: 'deny' };
	});
	// A prototype's own policy can't stop WebRTC, which could carry words out.
	window.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
	if (!headless) window.once('ready-to-show', () => window.show());
	// A hidden one can still be looking a page over, and would keep the app open.
	window.once('closed', () => app.quit());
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
		link = await server.link;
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
		// Unlike focus, this brings back an app hidden with ⌘H too.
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
