<script lang="ts" module>
	/** How far it is from the screen's top, and from what's under it. */
	const edge = 6;
	const gap = 8;
	/** On a phone it's never made less high than this, so there's always a line of it over its button. */
	const lowest = 96;
	/** What the round button takes at a phone's foot, with the room around it. */
	const button = 58;
	/** What's left for one at the top of a phone's screen, so nothing comes over it. */
	export const leaves = edge + lowest + gap;
</script>

<script lang="ts">
	import type { ComponentProps, Snippet } from 'svelte';
	import { innerHeight } from 'svelte/reactivity/window';
	import { Banner } from 'tglow-ui';
	import type { Rect } from '../core/types.ts';
	import { listPlace } from './CommentList.svelte';

	type Props = Pick<ComponentProps<typeof Banner>, 'color' | 'icon' | 'actions'> & {
		/** The stage around the screen, from the screen's top left. On a phone the screen is all of it. */
		bounds?: Rect;
		/** Where a phone's sheet or its tools' panel starts, from the window's top, while one is open. */
		sheetTop?: number;
		/** Told where it ends, from there too, and once it's gone. */
		onend?: (end?: number) => void;
		/** Closes it. None, for one that its own buttons do. */
		onclose?: () => void;
		children: Snippet;
	};
	const { bounds, sheetTop, onend, onclose, ...banner }: Props = $props();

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
	/** On a phone it ends over the sheet, or the round button's place at the foot, and scrolls. */
	const highest = $derived.by(() => {
		if (place || !notice) return place?.highest;
		const under = sheetTop ?? (innerHeight.current ?? 0) - button;
		return Math.max(lowest, under - notice.getBoundingClientRect().top - gap);
	});
</script>

<!-- A notice over the prototype: the kit's banner, in a place of its own. It stays until it's closed. -->
<div
	class={[
		'pointer-events-auto absolute top-1.5 z-2 rounded-lg shadow-lg',
		{ 'inset-x-2 mx-auto max-w-md': !place },
	]}
	style:left={place && `${place.left}px`}
	style:top={place && `${place.top}px`}
	style:width={place && `${place.width}px`}
	style:--highest={highest && `${highest}px`}
	bind:this={notice}
	bind:offsetHeight={height}
>
	<Banner
		{...banner}
		class="max-h-(--highest) rounded-lg px-3 py-2.5"
		isDismissible={Boolean(onclose)}
		dismissLabel="Close this notice"
		onclick={onclose}
	/>
</div>
