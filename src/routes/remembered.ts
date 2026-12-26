/**
 * How the person left the screen. It's in cookies, as the desktop app's port is new each time and a
 * browser keeps nothing else from one port to the next.
 */
export const remembered = { share: 'artifacts-share', size: 'artifacts-size' };

const aYear = 60 * 60 * 24 * 365;

export function remember(what: keyof typeof remembered, value: string | number) {
	// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API answers later than a quit can wait
	document.cookie = `${remembered[what]}=${value}; Path=/; Max-Age=${aYear}; SameSite=Strict`;
}
