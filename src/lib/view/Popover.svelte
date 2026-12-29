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
		/** What it's about, in sight or not, on the ground, which slides to `shift`. */
		near: Rect;
		ground: HTMLElement | undefined;
		shift: number;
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
		shift,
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
	/**
	 * All of it with a field of all the lines it shows at once: 5 px over it, 5.4 lines and the arrow's row.
	 * By touch it's 4.4 taller lines, under a row with its title.
	 */
	const grown = $derived(touched.current ? '12.5rem' : '9.25rem');

	/** One of them in the window's pixels. */
	function inWindow({ x, y, width, height }: Rect, on: HTMLElement | undefined) {
		const from = on?.getBoundingClientRect();
		return from ? { x: from.left + x, y: from.top + y, width, height } : null;
	}
	/**
	 * As a keyboard goes, there's room under what it's about only till that has slid back down. That never
	 * counts, or it would go under it for a moment.
	 */
	const area = () => {
		const [all, slides] = [inWindow(bounds, still), inWindow(bounds, ground)];
		return all && slides && { ...all, height: all.height + Math.min(0, slides.y - all.y - shift) };
	};
	/** A new one for each comment: the kit chooses its side afresh then, and the field stays as it is. */
	const part = $derived.by(() => {
		void of;
		return () => inWindow({ ...near, y: near.y - more, height: near.height + 2 * more }, ground);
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
	growsTo={writing ? grown : undefined}
	width={touched.current ? '24rem' : '20.625rem'}
	role="dialog"
	aria-label={label}
	data-scrolls
	class={[
		// Under a menu that's opened with it there, by the keyboard: the kit closes what's drawn on top first.
		'pointer-events-auto z-40 cursor-auto p-0 focus-visible:ring-focus focus-visible:ring-primary',
		// Laid out from its end, it opens at what was said last, and stays at the line that's written.
		'flex-col-reverse overflow-y-auto overscroll-contain [overflow-anchor:none]',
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
		class={[
			'[--pad:0.5rem] pointer-coarse:[--pad:0.625rem]',
			writing ? 'pt-1.25 pl-3' : 'px-3 py-(--pad)',
		]}
	>
		{@render children()}
	</div>
</DropdownPopover>
