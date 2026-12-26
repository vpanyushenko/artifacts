<script lang="ts">
	import { prefersReducedMotion } from 'svelte/motion';
	import { type Going, goesAfter } from '../core/going.ts';

	type Props = {
		/** Whose time it shows. */
		going: Going;
		/** Whether it's on the app's own ground, and not over a prototype. */
		bare?: boolean;
	};
	const { going, bare = false }: Props = $props();

	let left = $state<SVGCircleElement>();
	// It runs down as long as the server waits, and is whole while that waits for someone. Without motion
	// it's whole until they go.
	$effect(() => {
		if (!left || going.is !== 'soon' || prefersReducedMotion.current) return;
		const { in: lasts = 0 } = going;
		const from = 100 * (1 - Math.min(1, lasts / goesAfter));
		const run = left.animate([{ strokeDashoffset: from }, { strokeDashoffset: 100 }], {
			duration: lasts,
			fill: 'forwards',
		});
		return () => run.cancel();
	});
</script>

<!-- What's left of the time until a comment goes, around its number. -->
<svg viewBox="0 0 32 32" aria-hidden="true">
	{#if !bare}
		<circle class="under" cx="16" cy="16" r="13.75" />
	{/if}
	<circle class="left" cx="16" cy="16" r="13.75" pathLength="100" bind:this={left} />
</svg>

<style>
	svg {
		position: absolute;
		inset: -5px;
		width: calc(100% + 10px);
		height: calc(100% + 10px);
		rotate: -90deg;
		fill: none;
		pointer-events: none;
	}

	/* Whatever the prototype has there, it's seen. */
	.under {
		stroke: #fff;
		stroke-width: 4.5;
	}

	.left {
		stroke: var(--color-mark);
		stroke-width: 2.25;
		stroke-dasharray: 100;
	}
</style>
