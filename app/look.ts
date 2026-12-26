// Looks a prototype's page over for the check, in a window that never shows: opened as a phone, a
// tablet or a desktop would, on the page as the server seals it.
import type { LookAsk, Seen } from '../src/lib/guide/check.ts';
import { hiddenWindow } from './hidden.ts';

/** All of a page's screenfuls, with time to spare. What takes longer doesn't answer. */
const longest = 30_000;

/** The check's own scripts run in a world of this name, apart from the page's. */
const world = 'check';

/** Looks over a page of the server at `origin`. On the signal it closes its window, and fails. */
export async function lookAt(
	origin: string,
	{ path, width, height, scale, touch, script, most }: LookAsk,
	signal: AbortSignal,
): Promise<Seen> {
	signal.throwIfAborted();
	const seen: Seen = { found: [], errors: [], left: [], screens: [], stuck: false };
	const window = hiddenWindow({ width, height, scale, only: `${origin}/page/` });
	const { webContents } = window;
	// With this header, a page that goes somewhere is an error page before anyone can stop it. The app
	// finds no address but the server's (main.ts), so nothing leaves without it either.
	webContents.session.webRequest.onHeadersReceived(({ responseHeaders = {} }, answer) => {
		delete responseHeaders['connection-allowlist'];
		answer({ responseHeaders });
	});
	webContents.on('will-navigate', ({ url }) => seen.left.push(url));
	const page = webContents.debugger;
	page.attach();
	page.on('message', (_, method, { exceptionDetails: thrown } = {}) => {
		if (method !== 'Runtime.exceptionThrown') return;
		const says = String(thrown.exception?.description ?? thrown.text).split('\n')[0] ?? '';
		seen.errors.push({ says, line: thrown.lineNumber + 1 });
	});

	async function look() {
		// Nothing it's asked is answered before there's a page in the window.
		await window.loadURL('about:blank');
		await page.sendCommand('Page.enable');
		await page.sendCommand('Runtime.enable');
		await page.sendCommand('Emulation.setDeviceMetricsOverride', {
			...{ width, height, deviceScaleFactor: scale, mobile: touch },
		});
		await page.sendCommand('Emulation.setTouchEmulationEnabled', { enabled: touch });
		// Its pictures are of a page at rest, the same each time it looks the same. A scrollbar fades.
		await page.sendCommand('Emulation.setScrollbarsHidden', { hidden: true });
		await page.sendCommand('Emulation.setEmulatedMedia', {
			features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
		});
		await page.sendCommand('Page.addScriptToEvaluateOnNewDocument', {
			source: `globalThis.watched = ${script};`,
			worldName: world,
		});
		await window.loadURL(`${origin}${path}`);
		const { frameTree } = await page.sendCommand('Page.getFrameTree');
		const { executionContextId: contextId } = await page.sendCommand('Page.createIsolatedWorld', {
			frameId: frameTree.frame.id,
			worldName: world,
		});
		const run = async (expression: string) => {
			const { result, exceptionDetails: thrown } = await page.sendCommand('Runtime.evaluate', {
				...{ expression, contextId, awaitPromise: true, returnByValue: true },
			});
			if (thrown) throw new Error(thrown.exception?.description ?? thrown.text);
			return result.value;
		};
		while (seen.screens.length < most.screens) {
			const now = await run('watched.next()');
			if (!now) break;
			const { shows } = now;
			const isTaken = shows || seen.screens.length < most.pictures;
			const shot = isTaken && (await page.sendCommand('Page.captureScreenshot', { format: 'png' }));
			seen.screens.push({ shows, ...(shot && { picture: shot.data }) });
		}
		seen.found = await run('watched.found()');
	}

	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<void>((done, fail) => {
		timer = setTimeout(() => {
			seen.stuck = true;
			done();
		}, longest);
		signal.addEventListener('abort', () => fail(signal.reason), { once: true });
	});
	const looked = look();
	// Closing its window ends what it waits for, once nobody listens.
	looked.catch(() => {});
	try {
		await Promise.race([looked, late]);
		return seen;
	} finally {
		clearTimeout(timer);
		window.destroy();
	}
}
