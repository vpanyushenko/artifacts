<script lang="ts">
	import type { Snippet } from 'svelte';
	import { DropdownPopover, DropdownWrapper } from 'tglow-ui';
	import type { PopoverCloseReason } from 'tglow-ui/ui/dropdown/context.svelte.js';
	import type { Rect } from '../core/types.ts';
	import { touched } from '../narrow.ts';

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
		/** Escape, or a press outside it, is closing it. Gives whether what it holds is over with. */
		onclose: (reason: PopoverCloseReason) => Promise<boolean>;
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
		onclose,
		children,
	}: Props = $props();

	const edge = 8;
	/** The kit's own, between it and what it hangs from. */
	const gap = 8;
	/** Besides that, for the number on the corner of what it's about. */
	const more = 2;
	let height = $state(0);
	/** What it takes, with the room around it. */
	const tall = $derived(more + gap + height + edge);
	/**
	 * Where the stage has room for it: under what it's about, over that, or on it. The kit goes by the
	 * whole window, so it would lie on what's above the stage. Once it can be told what to stay within,
	 * this, the width and what `place` keeps to go.
	 */
	const side = $derived.by(() => {
		if (near.y + near.height + tall <= bounds.y + bounds.height) return 'under';
		return near.y - tall >= bounds.y ? 'over' : 'on';
	});
	const width = $derived(
		`min(${touched.current ? '24rem' : '20.625rem'}, ${bounds.width - 2 * edge}px)`,
	);
	const within = (at: number, from: number, to: number) => Math.max(from, Math.min(to, at));

	/**
	 * What it hangs from, in the window's pixels: what of that is on the stage, or the edge it's all
	 * behind, so it's never over the chat.
	 */
	function place() {
		// The kit looks for room again as what's read here changes, so also as it grows.
		void height;
		const from = ground?.getBoundingClientRect();
		if (!from) return null;
		const last = bounds.y + bounds.height - edge - (side === 'on' ? tall : 0);
		const x = within(near.x, bounds.x + edge, bounds.x + bounds.width - edge);
		const y = within(near.y - more, bounds.y + edge, last);
		const end = within(near.y + near.height + more, y, last);
		return { x: from.left + x, y: from.top + y, width: near.width, height: end - y };
	}

	let isOpen = $state(true);
	async function close(reason: PopoverCloseReason) {
		// What was being sent and wasn't kept is there again, to try once more.
		if (!(await onclose(reason))) isOpen = true;
	}

	/**
	 * Whether the press that's under way began on what leaves this open. The kit asks that only of where a
	 * press ends, and one can slide off a button, or off the prototype, before it's let go.
	 */
	let isLetOff = false;
</script>

<svelte:window
	onpointerdowncapture={({ target }) => {
		isLetOff = target instanceof Element && target.closest('.js-tg-nohide-dropdown') !== null;
	}}
	onmouseupcapture={(event) => {
		if (isLetOff) event.stopPropagation();
		isLetOff = false;
	}}
/>

<DropdownPopover
	anchor={place}
	bind:isOpen
	onclose={close}
	horizontalAlign="left"
	verticalAlign={side === 'over' ? 'top' : 'bottom'}
	{width}
	role="dialog"
	aria-label={label}
	class={[
		// Under a menu that's opened with it there, by the keyboard: the kit closes what's drawn on top first.
		'pointer-events-auto z-40 cursor-auto overflow-y-auto p-0 focus-visible:ring-focus focus-visible:ring-primary',
		writing ? 'ring-primary' : '',
		isPlaced ? '' : 'opacity-0',
	].join(' ')}
	{@attach (node: HTMLElement) => {
		element = node;
		return () => {
			element = undefined;
		};
	}}
>
	<!-- It would close for each of its own buttons too, but for those in a wrapper inside it. The kit's class
	     for that would leave the note's own menu open as well, for a press beside that. -->
	<DropdownWrapper class="block w-full">
		<div
			class={writing ? 'pt-1.25 pl-3' : 'px-3 py-2 pointer-coarse:py-2.5'}
			bind:offsetHeight={height}
		>
			{@render children()}
		</div>
	</DropdownWrapper>
</DropdownPopover>
