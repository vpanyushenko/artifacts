<script lang="ts">
	import type { Snippet } from 'svelte';
	import { sight } from './sight.svelte.ts';

	type Props = {
		/** Goes from sight while the window is being zoomed or moved over, and is back in its new place. */
		fades?: boolean;
		children: Snippet;
	};
	const { fades = false, children }: Props = $props();

	const now = $derived(sight.now);
	const isAll = $derived(!now.isZoomed && !now.isTyping);

	let moving = $state(false);
	$effect(() => {
		if (!fades || !now.isZoomed) return;
		moving = true;
		const still = setTimeout(() => {
			moving = false;
		}, 150);
		return () => clearTimeout(still);
	});
</script>

<!-- What stays in reach on a phone, above its keyboard, and the same size however far the window is
     zoomed in on. At rest it has no transform: the kit's menus in it find their place by the window. -->
<div
	class={['reach', { moving: moving && now.isZoomed }]}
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

	.moving {
		opacity: 0;
		transition: none;
	}
</style>
