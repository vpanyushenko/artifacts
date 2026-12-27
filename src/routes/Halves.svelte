<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		/** How much of the width the left half has, in percent. */
		share: number;
		left: Snippet;
		right: Snippet;
	};
	let { share = $bindable(), left, right }: Props = $props();

	/** How they start, and what a double click on the divider goes back to. */
	const usual = 40;
	/** The least each can be, in pixels. */
	const least = { left: 280, right: 340 };

	let width = $state(0);
	const min = $derived(width ? (least.left / width) * 100 : 0);
	const max = $derived(width ? Math.max(min, 100 - (least.right / width) * 100) : 100);
	const within = (to: number) => Math.min(max, Math.max(min, to));
	// The window can be narrower now than when `share` was picked.
	const now = $derived(within(share));

	const steps: Record<string, () => number> = {
		ArrowLeft: () => now - 2,
		ArrowRight: () => now + 2,
		Home: () => min,
		End: () => max,
	};
	function press(event: KeyboardEvent) {
		const step = steps[event.key];
		if (!step || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		share = within(step());
	}

	let halves: HTMLElement;
	let dragging = $state(false);
	function grab(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.button !== 0) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		dragging = true;
	}
	function drag(event: PointerEvent) {
		if (!dragging) return;
		share = within(((event.clientX - halves.getBoundingClientRect().left) / width) * 100);
	}
</script>

<div
	class={['halves', { dragging }]}
	style:--left="{share}%"
	style:--least-left="{least.left}px"
	style:--least-right="{least.right}px"
	bind:this={halves}
	bind:clientWidth={width}
>
	<div class="left">{@render left()}</div>
	<!-- A divider that moves is a control, as ARIA has it: https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<hr
		tabindex="0"
		aria-label="Chat's width"
		data-keeps-open
		aria-orientation="vertical"
		aria-valuenow={Math.round(now)}
		aria-valuemin={Math.round(min)}
		aria-valuemax={Math.round(max)}
		onkeydown={press}
		onpointerdown={grab}
		onpointermove={drag}
		onlostpointercapture={() => {
			dragging = false;
		}}
		ondblclick={() => {
			share = within(usual);
		}}
	>
	<div class="right">{@render right()}</div>
</div>

<style>
	.halves {
		display: grid;
		grid-template-rows: minmax(0, 1fr);
		grid-template-columns: minmax(var(--least-left), var(--left)) 0 minmax(var(--least-right), 1fr);
		height: 100%;
	}

	.left,
	.right {
		min-width: 0;
		min-height: 0;
	}

	.left {
		overflow: auto;
		border-right: 1px solid var(--color-gray-200);
	}

	hr {
		position: relative;
		z-index: 1;
		width: 9px;
		height: auto;
		margin: 0 0 0 -5px;
		overflow: visible;
		border: 0;
		cursor: col-resize;
		touch-action: none;
	}

	hr::after {
		position: absolute;
		inset: 0 auto 0 3px;
		width: 3px;
		background: var(--color-primary);
		content: "";
		opacity: 0;
		transition: opacity var(--motion-duration-quick) var(--motion-ease-out);
	}

	hr:hover::after,
	hr:focus-visible::after,
	.dragging hr::after {
		opacity: 1;
	}

	hr:focus-visible {
		outline: none;
	}

	.dragging {
		cursor: col-resize;
		user-select: none;
	}

	/* A phone has room for the prototype alone. */
	@media (max-width: 639px) {
		.halves {
			grid-template-columns: minmax(0, 1fr);
		}

		.left,
		hr {
			display: none;
		}
	}
</style>
