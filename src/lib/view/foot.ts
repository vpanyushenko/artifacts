/**
 * Shows what has just come at the foot of what scrolls around it, as why something that was pressed for
 * wasn't kept. The page itself stays.
 */
export function atFoot(node: Element) {
	const holds = node.closest('[data-scrolls]');
	holds?.scrollTo({ top: holds.scrollHeight });
}
