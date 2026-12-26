<script lang="ts">
	import { prefersReducedMotion } from 'svelte/motion';
	import { goesAfter } from '../core/going.ts';
	import type { Waiting } from './waits.ts';

	type Props = {
		/** Whose time it shows. */
		going: Waiting;
		/** Whether it's on the app's own ground, and not over a prototype. */
		bare?: boolean;
	};
	const { going, bare = false }: Props = $props();

	/** Closer in a list, where the words begin right beside it. */
	const r = $derived(bare ? 12.75 : 14.75);
	const until = $derived(going.until);
	let left = $state<SVGCircleElement>();
	// It runs down as long as the server waits, and is whole while that waits for someone. Without motion
	// it's whole until they go.
	$effect(() => {
		if (!left || until === undefined || prefersReducedMotion.current) return;
		const lasts = Math.max(0, until - performance.now());
		const from = 100 * (1 - Math.min(1, lasts / goesAfter));
		const run = left.animate([{ strokeDashoffset: from }, { strokeDashoffset: 100 }], {
			duration: lasts,
			fill: 'forwards',
		});
		return () => run.cancel();
	});
</script>

<!-- What's left of the time until a comment goes, around its number. -->
<svg class={{ bare }} viewBox={bare ? '4 4 28 28' : '0 0 36 36'} aria-hidden="true">
	{#if !bare}
		<circle class="under" cx="18" cy="18" r="14.5" />
	{/if}
	<circle class="track" cx="18" cy="18" {r} />
	<circle class="left" cx="18" cy="18" {r} pathLength="100" bind:this={left} />
</svg>

<style>
	svg {
		position: absolute;
		inset: -7px;
		width: calc(100% + 14px);
		height: calc(100% + 14px);
		rotate: -90deg;
		fill: none;
		pointer-events: none;
	}

	.bare {
		inset: -4px;
		width: calc(100% + 8px);
		height: calc(100% + 8px);
	}

	/* Whatever the prototype has there, it's seen. */
	.under {
		stroke: #fff;
		stroke-width: 7;
	}

	.track,
	.left {
		stroke: var(--color-mark);
		stroke-width: 2.5;
	}

	.track {
		opacity: 0.22;
	}

	.left {
		stroke-dasharray: 100;
	}
</style>
