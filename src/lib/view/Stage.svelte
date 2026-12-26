<script lang="ts">
	import type { Prototype, Version } from '../core/types.ts';
	import { type Size, sizes } from './sizes.ts';

	type Props = { prototype: Prototype; version: Version; size: Size };
	const { prototype, version, size }: Props = $props();

	let width = $state(0);
	let height = $state(0);
	const screen = $derived(sizes[size]);
	const scale = $derived(Math.min(1, width / screen.width, height / screen.height));

	let loaded = $state.raw<Version>();
	// Another version loads out of sight over the one that shows, so nothing blanks between them.
	const pages = $derived([...(loaded && loaded.page !== version.page ? [loaded] : []), version]);
</script>

<div class="stage" aria-busy={loaded?.page !== version.page}>
	<div class="room" bind:clientWidth={width} bind:clientHeight={height}>
		<div
			class="screen"
			style:width="{screen.width * scale}px"
			style:height="{screen.height * scale}px"
		>
			{#each pages as one (one.page)}
				<iframe
					src={one.page}
					title="{prototype.title}, version {one.number}"
					sandbox="allow-scripts"
					referrerpolicy="no-referrer"
					class={{ waiting: one.page !== loaded?.page }}
					style:width="{screen.width}px"
					style:height="{screen.height}px"
					style:scale
					onload={() => {
						if (one.page === version.page) loaded = one;
					}}
				></iframe>
			{/each}
		</div>
	</div>
</div>

<style>
	.stage {
		overflow: hidden;
		min-height: 0;
		padding: 18px;
		background: var(--surface);
	}

	.room {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
	}

	.screen {
		position: relative;
		overflow: hidden;
		border-radius: 10px;
		background: var(--background);
		box-shadow:
			0 1px 3px rgb(0 0 0 / 14%),
			0 8px 26px rgb(0 0 0 / 10%);
	}

	iframe {
		position: absolute;
		inset: 0 auto auto 0;
		border: 0;
		transform-origin: 0 0;
	}

	.waiting {
		visibility: hidden;
	}
</style>
