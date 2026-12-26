<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Rect } from '../core/types.ts';

	type Props = {
		label: string;
		/** What it's about, and where there's room for it, on the same ground. */
		near: Rect;
		bounds: Rect;
		/** How far down that ground is moved, in pixels. It moves along. */
		shift?: number;
		writing?: boolean;
		/** Not yet, while what it's about is still being looked for: it's there, unseen. */
		isPlaced?: boolean;
		/** Itself on the page, to give it the keyboard. */
		element?: HTMLElement;
		children: Snippet;
	};
	let {
		label,
		near,
		bounds,
		shift = 0,
		writing = false,
		isPlaced = true,
		element = $bindable(),
		children,
	}: Props = $props();

	const gap = 10;
	const edge = 8;
	let width = $state(0);
	let height = $state(0);
	const left = $derived(
		Math.max(bounds.x + edge, Math.min(near.x, bounds.x + bounds.width - width - edge)),
	);
	const top = $derived.by(() => {
		const end = bounds.y + bounds.height - edge;
		const below = near.y + near.height + gap;
		const above = near.y - height - gap;
		if (below + height <= end && below >= bounds.y + edge) return below;
		if (above >= bounds.y + edge && above + height <= end) return above;
		// With no room on either side it's in it, and at the edge that one out of sight is behind.
		return Math.max(bounds.y + edge, Math.min(below, end - height));
	});
</script>

<!-- The kit's popover hangs from a control on the page. This one is by a part of the prototype,
     which scrolls in its own frame, so it's placed here and looks as the kit's does. -->
<section
	class={[
		'pointer-events-auto absolute z-2 w-66 rounded-md bg-background-100 text-sm text-gray-1000 shadow-lg ring-1 pointer-coarse:w-75',
		writing ? 'py-1.5 pr-1.5 pl-3 ring-primary' : 'px-3 py-2 ring-gray-alpha-400',
		'outline-hidden focus-visible:ring-focus focus-visible:ring-primary',
		{ 'opacity-0': !isPlaced },
	]}
	aria-label={label}
	tabindex="-1"
	bind:this={element}
	style:left="{left}px"
	style:top="{top}px"
	style:translate={shift ? `0 ${shift}px` : undefined}
	style:max-width="{bounds.width - 2 * edge}px"
	bind:offsetWidth={width}
	bind:offsetHeight={height}
>
	{@render children()}
</section>

<style>
	/* As its page does, in Stage.svelte. */
	section {
		transition: translate var(--motion-duration-base) var(--motion-ease-out);
	}
</style>
