<script lang="ts" module>
	/** How far it is from the screen's top, and from what's under it. */
	const edge = 6;
	const gap = 8;
	/** On a phone it's never made less high than this, so there's always a line of it. */
	const lowest = 56;
	/** What's left for one at the top of a phone's screen, so nothing comes over it. */
	export const leaves = edge + lowest + gap;
</script>

<script lang="ts">
	import { X } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import type { Rect } from '../core/types.ts';
	import Button from '../kit/Button.svelte';
	import { listPlace } from './CommentList.svelte';

	type Props = {
		/** The stage around the screen, from the screen's top left. On a phone the screen is all of it. */
		bounds?: Rect;
		/** Where a phone's sheet or its tools' panel starts, from the window's top, while one is open. */
		sheetTop?: number;
		/** Told where it ends, from there too, and once it's gone. */
		onend?: (end?: number) => void;
		/** What stands ahead of its first line. */
		icon?: Snippet;
		/** Closes it. None, for one that its own buttons do. */
		onclose?: () => void;
		children: Snippet;
	};
	const { bounds, sheetTop, onend, icon, onclose, children }: Props = $props();

	const widest = 448;
	/** Its words need this much. */
	const least = 240;
	/**
	 * In the stage's middle, or as near to that as leaves the list of comments its place at the right.
	 * It's so with the list closed too, so neither moves as the other comes. Beside a chat there can be
	 * no room for both: the list then comes over it. It's at the screen's top, or at the stage's when
	 * that's out of sight.
	 */
	const place = $derived.by(() => {
		if (!bounds) return;
		const list = listPlace();
		const beside = bounds.width - list.edge - list.width - gap;
		const end = beside - gap < least ? bounds.width - gap : beside;
		const width = Math.min(widest, end - gap);
		const left = bounds.x + Math.min((bounds.width - width) / 2, end - width);
		const top = Math.max(0, bounds.y) + edge;
		return { left, top, width, highest: bounds.y + bounds.height - top - edge };
	});
	let notice = $state<HTMLElement>();
	let height = $state(0);
	$effect(() => {
		void [height, place];
		onend?.(notice?.getBoundingClientRect().bottom);
	});
	$effect(() => () => onend?.());
	/** On a phone it ends over the sheet, and scrolls. */
	const highest = $derived(
		sheetTop === undefined || !notice
			? place?.highest
			: Math.max(lowest, sheetTop - notice.getBoundingClientRect().top - gap),
	);
</script>

<!-- A notice over the prototype. As the kit's notices look, and it stays until it's closed. The kit's
     banner stands in a page: it has no place for an icon, and doesn't scroll where there's little room.
     Once it does both, over a page too, it takes this one's place. -->
<div
	role="status"
	class={[
		'pointer-events-auto absolute top-1.5 z-2 flex items-start gap-2.5 overflow-auto overscroll-contain rounded-lg bg-background-100 py-1.5 pr-1.5 pl-3 text-sm text-gray-1000 shadow-lg ring-1 ring-gray-alpha-400',
		// On a phone there's room under it for the round button.
		{ 'inset-x-2 mx-auto max-h-[calc(100%-4.5rem)] max-w-md': !place },
	]}
	style:left={place && `${place.left}px`}
	style:top={place && `${place.top}px`}
	style:width={place && `${place.width}px`}
	style:max-height={highest && `${highest}px`}
	bind:this={notice}
	bind:offsetHeight={height}
>
	{#if icon}
		<!-- In the middle of the first line. -->
		<span class="grid h-7 shrink-0 place-items-center">{@render icon()}</span>
	{/if}
	<div class="min-w-0 flex-1 wrap-anywhere">{@render children()}</div>
	{#if onclose}
		<Button
			icon={X}
			ariaLabel="Close"
			tip="Close"
			class="sticky top-0 h-7 min-w-7 rounded-full"
			onclick={onclose}
		/>
	{/if}
</div>
