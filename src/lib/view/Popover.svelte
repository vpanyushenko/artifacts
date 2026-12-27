<script lang="ts">
	import type { Snippet } from 'svelte';
	import { DropdownPopover, DropdownWrapper } from 'tglow-ui';
	import type { Rect } from '../core/types.ts';
	import { touched } from '../narrow.ts';
	import { sight } from './sight.svelte.ts';

	type Props = {
		label: string;
		/** What it's about, and where there's room for it, on the same ground, which can move. */
		near: Rect;
		bounds: Rect;
		ground: HTMLElement | undefined;
		writing?: boolean;
		/** Not yet, while what it's about is still being looked for: it's there, unseen. */
		isPlaced?: boolean;
		/** Itself on the page, to give it the keyboard. */
		element?: HTMLElement;
		/** Escape was pressed elsewhere on the page. */
		onescape: () => void;
		children: Snippet;
	};
	let {
		label,
		near,
		bounds,
		ground,
		writing = false,
		isPlaced = true,
		element = $bindable(),
		onescape,
		children,
	}: Props = $props();

	const edge = 8;
	const isTyping = $derived(sight.now.isTyping);
	const within = (at: number, from: number, to: number) => Math.max(from, Math.min(to, at));

	/**
	 * What it hangs from, in the window's pixels: what of that is on the stage, or the edge it's all
	 * behind. So it's never over the chat, nor under a tablet's keyboard, which the kit doesn't see.
	 */
	function place() {
		const from = ground?.getBoundingClientRect();
		if (!from) return null;
		const under = isTyping && element ? element.offsetHeight + edge : 0;
		const last = bounds.y + bounds.height - edge - under;
		const x = within(near.x, bounds.x + edge, bounds.x + bounds.width - edge);
		const y = within(near.y, bounds.y + edge, last);
		const height = within(near.y + near.height, y, last) - y;
		return { x: from.left + x, y: from.top + y, width: near.width, height };
	}

	/** The kit takes Escape for itself wherever it's pressed, and doesn't say so. A field or a menu has its own. */
	function hearEscape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !(event.target instanceof Element)) return;
		if (event.target.closest('[data-tg-popover-surface], input, textarea, [contenteditable]'))
			return;
		event.preventDefault();
		event.stopImmediatePropagation();
		onescape();
	}
</script>

<svelte:window onkeydowncapture={hearEscape} />

<!-- The kit would close it for any press outside, as on the divider or for one more line of a drawing,
     so what it asks isn't done: Markup.svelte knows what each press is for. -->
<DropdownPopover
	anchor={place}
	bind:isOpen={() => true, () => {}}
	horizontalAlign="left"
	verticalAlign={isTyping ? 'bottom' : 'auto'}
	width={touched.current ? '24rem' : '20.625rem'}
	role="dialog"
	aria-label={label}
	class={[
		'pointer-events-auto cursor-auto overflow-y-auto focus-visible:ring-focus focus-visible:ring-primary',
		writing ? 'pt-1.25 pr-0 pb-0 pl-3 ring-primary' : 'px-3 pointer-coarse:py-2.5',
		isPlaced ? '' : 'opacity-0',
	].join(' ')}
	{@attach (node: HTMLElement) => {
		element = node;
		return () => {
			element = undefined;
		};
	}}
>
	<!-- It would close for each of its own buttons too, but for those in a wrapper inside it. -->
	<DropdownWrapper class="block w-full">{@render children()}</DropdownWrapper>
</DropdownPopover>
