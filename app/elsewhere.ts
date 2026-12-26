import { shell } from 'electron';

/**
 * Opens a page of the server's in the system's default browser, with the key from `link`, which the
 * browser needs once. Nothing but a prototype's own page: that's all the window has links out to.
 */
export async function openInBrowser(url: string, link: string, headless: boolean) {
	const to = new URL(url);
	const from = new URL(link);
	if (to.origin !== from.origin || !to.pathname.startsWith('/open/')) return;
	to.searchParams.set('key', from.searchParams.get('key') ?? '');
	// With no window on the screen, as in a check, none is opened there either.
	if (headless) console.log(`opened ${to.href}`);
	else await shell.openExternal(to.href);
}
