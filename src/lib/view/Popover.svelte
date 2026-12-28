<script lang="ts">
	import type { Snippet } from 'svelte';
	import { DropdownPopover } from 'tglow-ui';
	import type { PopoverCloseReason } from 'tglow-ui/ui/dropdown/context.svelte.js';
	import type { Rect } from '../core/types.ts';
	import { touched } from '../narrow.ts';

	type Props = {
		label: string;
		/** What it's about, and the area it stays in, on the same ground, which can move. */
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

	/** The kit's own, between it and the area's edges, and between it and what it hangs from. */
	const [edge, gap] = [8, 8];
	/** Besides that, for the number on the corner of what it's about. */
	const more = 2;
	let height = $state(0);
	const within = (at: number, from: number, to: number) => Math.max(from, Math.min(to, at));

	/**
	 * What it's about, or the edge of the area that's behind. The kit closes what hangs from something out
	 * of sight, and the divider or a zoom that takes a part there leaves this open.
	 */
	const part = $derived.by(() => {
		const [left, top] = [bounds.x + edge, bounds.y + edge];
		const [right, bottom] = [bounds.x + bounds.width - edge, bounds.y + bounds.height - edge];
		const y = within(near.y - more, top, bottom);
		const end = within(near.y + near.height + more, y, bottom);
		return { x: within(near.x, left, right), y, width: near.width, height: end - y };
	});
	/**
	 * Where there's room for all of it: under that, over it, or on it. The kit goes under with room for a
	 * few lines, and scrolls the rest.
	 */
	const side = $derived.by(() => {
		const takes = gap + height + edge;
		if (part.y + part.height + takes <= bounds.y + bounds.height) return 'under';
		return part.y - takes >= bounds.y ? 'over' : 'on';
	});

	/** One of them in the window's pixels. */
	function inWindow({ x, y, width, height }: Rect) {
		const from = ground?.getBoundingClientRect();
		return from ? { x: from.left + x, y: from.top + y, width, height } : null;
	}
	const area = () => inWindow(bounds);
	/**
	 * Hung from all the height there is, the kit has it on that, along the area's foot. The area's new size
	 * is heard a moment after the divider or the window gives it, and the page takes a moment to slide clear
	 * of a tablet's keyboard. Until then this can be past the window's edge, which is out of sight too.
	 */
	function place() {
		const at = inWindow(side === 'on' ? { ...part, y: bounds.y, height: bounds.height } : part);
		return (
			at && {
				...at,
				x: within(at.x, edge - at.width, innerWidth - edge),
				y: within(at.y, edge - at.height, innerHeight - edge),
			}
		);
	}

	let isOpen = $state(true);
	async function close(reason: PopoverCloseReason) {
		// What was being sent and wasn't kept is there again, to try once more.
		if (!(await onclose(reason))) isOpen = true;
	}
</script>

<DropdownPopover
	anchor={place}
	boundary={area}
	bind:isOpen
	{keepOpenOn}
	closeOnPick={false}
	onclose={close}
	horizontalAlign="left"
	verticalAlign={side === 'over' ? 'top' : 'bottom'}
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
	<div
		class={writing ? 'pt-1.25 pl-3' : 'px-3 py-2 pointer-coarse:py-2.5'}
		bind:offsetHeight={height}
	>
		{@render children()}
	</div>
</DropdownPopover>
