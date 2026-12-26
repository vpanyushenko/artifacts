/**
 * Shuts WebRTC, the one way out that a page's policy leaves open, where the browser doesn't shut it
 * itself. Like frame.ts it's sent to the prototype's page as its own text, and runs before any of
 * the page's scripts.
 */
export function shutWaysOut() {
	for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'mozRTCPeerConnection']) {
		Object.defineProperty(window, name, { value: undefined, configurable: false, writable: false });
	}
	// A page within this one would have them again. Nothing from elsewhere opens there anyway.
	const within = 'iframe, frame, object, embed';
	const watcher = new MutationObserver((changes) => {
		for (const { addedNodes } of changes) {
			for (const node of addedNodes) {
				if (!(node instanceof Element)) continue;
				if (node.matches(within)) node.remove();
				else for (const one of node.querySelectorAll(within)) one.remove();
			}
		}
	});
	const watch = (root: Node) => watcher.observe(root, { childList: true, subtree: true });
	watch(document);
	// What's in a shadow is out of the document's sight. One written in HTML isn't made: see script.ts.
	const { attachShadow } = Element.prototype;
	Element.prototype.attachShadow = function (options) {
		const root = attachShadow.call(this, options);
		watch(root);
		return root;
	};
	for (const [on, name] of [
		[Element.prototype, 'setHTMLUnsafe'],
		[ShadowRoot.prototype, 'setHTMLUnsafe'],
		[Document, 'parseHTMLUnsafe'],
	] as const) {
		Object.defineProperty(on, name, { value: undefined });
	}
}
