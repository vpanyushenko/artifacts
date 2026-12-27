/**
 * How the person left the screen. It's in cookies, as the desktop app's port is new each time and a
 * browser keeps nothing else from one port to the next.
 */
export const remembered = {
	share: 'artifacts-share',
	/** The size that was picked. Before there was Fill, `artifacts-size` was kept with nobody picking it. */
	size: 'artifacts-picked-size',
	open: 'artifacts-open',
	version: 'artifacts-version',
	agent: 'artifacts-agent',
};

const aYear = 60 * 60 * 24 * 365;

export function remember(what: keyof typeof remembered, value: string | number) {
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API answers later than a quit can wait
	document.cookie = `${remembered[what]}=${encodeURIComponent(value)}; Path=/; Max-Age=${aYear}; SameSite=Strict`;
}
