<script lang="ts">
	import { X } from '@lucide/svelte';
	import Button from '../kit/Button.svelte';
	import type { Zoom } from './zoom.svelte.ts';

	type Props = {
		zoom: Zoom;
		/** Its button is about to go with the keyboard on it. */
		onleave: () => void;
	};
	const { zoom, onleave }: Props = $props();

	let box = $state<HTMLElement>();
	$effect.pre(() => {
		if (!zoom.isIn && box?.contains(document.activeElement)) onleave();
	});

	// Said once it holds still, and not at each step of a pinch.
	let said = $state('');
	let wasIn = false;
	$effect(() => {
		const { isIn, percent } = zoom;
		const later = setTimeout(() => {
			if (isIn) said = `Zoomed to ${percent} percent`;
			else if (wasIn) said = 'All of it shows';
			wasIn = isIn;
		}, 400);
		return () => clearTimeout(later);
	});
</script>

<p class="sr-only" role="status">{said}</p>
{#if zoom.isIn}
	<!-- In the stage's corner, so nothing in the row over it moves. A comment being written stays open. -->
	<div
		class={[
			'absolute bottom-2.5 z-1 rounded-md bg-background-100 shadow-lg',
			zoom.side === 'left' ? 'left-2.5' : 'right-2.5',
		]}
		data-keeps-open
		bind:this={box}
	>
		<Button
			theme="outline"
			label="{zoom.percent}%"
			ariaLabel="Zoomed to {zoom.percent} percent. Show all of it"
			tip="Show all of it (0)"
			class="h-8 gap-1.5 px-2.5 tabular-nums"
			onmousedown={(event) => event.preventDefault()}
			onclick={() => zoom.leave()}
		>
			<X class="size-4 shrink-0" />
		</Button>
	</div>
{/if}
