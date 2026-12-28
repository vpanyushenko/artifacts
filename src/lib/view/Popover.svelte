<script lang="ts">
	import { type Snippet, tick } from 'svelte';
	import { DropdownPopover } from 'tglow-ui';
	import type { PopoverCloseReason } from 'tglow-ui/ui/dropdown/context.svelte.js';
	import type { Rect } from '../core/types.ts';
	import { touched } from '../narrow.ts';

	type Props = {
		label: string;
		/** Which comment it holds, by its id. None yet, for one whose part is still being looked for. */
		of: string | undefined;
		/** What it's about, in sight or not, on the ground, which slides. */
		near: Rect;
		ground: HTMLElement | undefined;
		/** The area it stays in, on what the ground slides in, so that it never moves with that. */
		bounds: Rect;
		still: HTMLElement | undefined;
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
		ground,
		bounds,
		still,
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
	function inWindow({ x, y, width, height }: Rect, on: HTMLElement | undefined) {
		const from = on?.getBoundingClientRect();
		return from ? { x: from.left + x, y: from.top + y, width, height } : null;
	}
	const area = () => inWindow(bounds, still);
	/** A new one for each comment: the kit chooses its side afresh then, and the field stays as it is. */
	const part = $derived.by(() => {
		void of;
		return () => inWindow({ ...near, y: near.y - more, height: near.height + 2 * more }, ground);
	});

	/**
	 * Which comment it has its side for. The kit goes by how tall all of it is, and what's out of sight in
	 * what's written is only measured as it's drawn, so until then that takes no less than all of it.
	 */
	let placed = $state<string>();
	$effect(() => {
		const now = of;
		tick().then(() => {
			placed = now;
		});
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
	data-scrolls
	class={[
		// Under a menu that's opened with it there, by the keyboard: the kit closes what's drawn on top first.
		'pointer-events-auto z-40 cursor-auto p-0 focus-visible:ring-focus focus-visible:ring-primary',
		// Laid out from its end, a long talk opens at what was said last.
		'flex-col-reverse overscroll-contain [overflow-anchor:none]',
		writing ? 'overflow-y-hidden ring-primary' : 'overflow-y-auto',
		isPlaced ? '' : 'opacity-0',
	].join(' ')}
	{@attach (node: HTMLElement) => {
		element = node;
		return () => {
			element = undefined;
		};
	}}
>
	<!-- What's read scrolls in it, under what sticks to its edges. What's written is a column that takes the
	     room there is. -->
	<div
		class={[
			writing
				? 'flex min-h-0 flex-col pl-3 [--edge:0.3125rem]'
				: 'px-3 py-(--pad) [--pad:0.5rem] pointer-coarse:[--pad:0.625rem]',
			writing && placed === of ? '[--counts:1]' : 'shrink-0',
		]}
	>
		{@render children()}
	</div>
</DropdownPopover>
