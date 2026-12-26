/**
 * Shuts WebRTC, the one way out that a page's policy leaves open. Like frame.ts it's sent to the
 * prototype's page as its own text, and runs before any of the page's scripts.
 */
export function shutWaysOut() {
	for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'mozRTCPeerConnection']) {
		Object.defineProperty(window, name, { value: undefined, configurable: false, writable: false });
	}
	// A page within this one would have them again. Nothing from elsewhere opens there anyway.
	const within = 'iframe, frame, object, embed';
	new MutationObserver((changes) => {
		for (const { addedNodes } of changes) {
			for (const node of addedNodes) {
				if (!(node instanceof Element)) continue;
				if (node.matches(within)) node.remove();
				else for (const one of node.querySelectorAll(within)) one.remove();
			}
		}
	}).observe(document, { childList: true, subtree: true });
}
