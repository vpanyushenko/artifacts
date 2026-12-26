<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Rect } from '../core/types.ts';

	type Props = {
		label: string;
		/** What it's about, and where there's room for it, on the same ground. */
		near: Rect;
		bounds: Rect;
		writing?: boolean;
		/** Itself on the page, to give it the keyboard. */
		element?: HTMLElement;
		children: Snippet;
	};
	let { label, near, bounds, writing = false, element = $bindable(), children }: Props = $props();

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
		return Math.max(bounds.y + edge, end - height);
	});
</script>

<section
	class={{ writing }}
	aria-label={label}
	tabindex="-1"
	bind:this={element}
	style:left="{left}px"
	style:top="{top}px"
	style:max-width="{bounds.width - 2 * edge}px"
	bind:offsetWidth={width}
	bind:offsetHeight={height}
>
	{@render children()}
</section>

<style>
	section {
		position: absolute;
		z-index: 2;
		pointer-events: auto;
		width: 264px;
		padding: 9px 12px;
		border: 1px solid var(--line-strong);
		border-radius: 12px;
		background: var(--background);
		box-shadow: 0 8px 28px rgb(0 0 0 / 20%);
		color: var(--text);
		font-size: 0.875rem;
		line-height: 1.45;
	}

	section:focus-visible {
		border-radius: 12px;
		outline-offset: 0;
	}

	.writing {
		padding: 7px 7px 7px 12px;
		border-color: var(--mark);
	}

	@media (pointer: coarse) {
		section {
			width: 300px;
		}
	}
</style>
