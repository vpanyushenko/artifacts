<script lang="ts">
	import type { Snippet } from 'svelte';
	import { DropdownPopover } from 'tglow-ui';
	import type { PopoverCloseReason } from 'tglow-ui/ui/dropdown/context.svelte.js';
	import type { Rect } from '../core/types.ts';
	import { touched } from '../narrow.ts';

	type Props = {
		label: string;
		/** Which comment it holds, by its id. None yet, for one whose part is still being looked for. */
		of: string | undefined;
		/** What it's about, in sight or not, and the area it stays in, on the same ground, which can move. */
		near: Rect;
		bounds: Rect;
		ground: HTMLElement | undefined;
		writing?: boolean;
		/** Not yet, while what it's about is still being looked for: it's there, unseen. */
		isPlaced?: boolean;
		/** Itself on the page, to give it the keyboard. */
		element?: HTMLElement;
		/** Whether a press there leaves it open. */
		keepOpenOn: (pressed: Element) => boolean;
		/** Escape, or a press outside it, is closing it. Gives whether what it holds is over with. */
		onclose: (reason: PopoverCloseReason) => Promise<boolean>;
		children: Snippet;
	};
	let {
		label,
		of,
		near,
		bounds,
		ground,
		writing = false,
		isPlaced = true,
		element = $bindable(),
		keepOpenOn,
		onclose,
		children,
	}: Props = $props();

	/** Between it and what it's about, besides the kit's own gap, for the number on the corner of that. */
	const more = 2;

	/** One of them in the window's pixels. */
	function inWindow({ x, y, width, height }: Rect) {
		const from = ground?.getBoundingClientRect();
		return from ? { x: from.left + x, y: from.top + y, width, height } : null;
	}
	const area = () => inWindow(bounds);
	/** A new one for each comment: the kit chooses its side afresh then, and the field stays as it is. */
	const part = $derived.by(() => {
		void of;
		return () => inWindow({ ...near, y: near.y - more, height: near.height + 2 * more });
	});

	let isOpen = $state(true);
	async function close(reason: PopoverCloseReason) {
		// What was being sent and wasn't kept is there again, to try once more.
		if (!(await onclose(reason))) isOpen = true;
	}
</script>

<DropdownPopover
	anchor={part}
	boundary={area}
	closeOutOfView={false}
	bind:isOpen
	{keepOpenOn}
	closeOnPick={false}
	onclose={close}
	horizontalAlign="left"
	verticalAlign="bottom"
	width={touched.current ? '24rem' : '20.625rem'}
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
	<div class={writing ? 'pt-1.25 pl-3' : 'px-3 py-2 pointer-coarse:py-2.5'}>
		{@render children()}
	</div>
</DropdownPopover>
