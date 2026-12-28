<script lang="ts">
	import type { Snippet } from 'svelte';
	import { sight } from './sight.svelte.ts';

	type Props = {
		/** Goes from sight while the window is zoomed or moved over, to be back in its new place. */
		yields?: boolean;
		children: Snippet;
	};
	const { yields = false, children }: Props = $props();

	const now = $derived(sight.now);
	const isAll = $derived(!now.isZoomed && !now.isTyping);

	let moving = $state(false);
	$effect(() => {
		if (!yields || !now.isZoomed) return;
		moving = true;
		const still = setTimeout(() => {
			moving = false;
		}, 150);
		return () => clearTimeout(still);
	});
	const isAway = $derived(yields && now.isZoomed && moving);
</script>

<!-- What stays in reach on a phone, above its keyboard, and the same size however far the window is
     zoomed in on. A menu in it is ReachMenu.svelte: the kit's own is placed in the window's pixels, and
     this has pixels of its own then. -->
<div
	class={['reach', { away: isAway }]}
	style:left={isAll ? undefined : `${now.left}px`}
	style:top={isAll ? undefined : `${now.top}px`}
	style:width={isAll ? undefined : `${now.width}px`}
	style:height={isAll ? undefined : `${now.height}px`}
	style:scale={now.isZoomed ? 1 / now.scale : undefined}
>
	{@render children()}
</div>

<style>
	.reach {
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		position: fixed;
		z-index: 3;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		transform-origin: 0 0;
		transition: opacity var(--motion-duration-quick) var(--motion-ease-out);
		pointer-events: none;
	}

	.away {
		visibility: hidden;
		opacity: 0;
		transition: none;
	}
</style>
