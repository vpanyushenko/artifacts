<script lang="ts">
	import type { Prototype } from '../core/types.ts';
	import SizePicker from './SizePicker.svelte';
	import Stage from './Stage.svelte';
	import type { Size } from './sizes.ts';

	let { prototype, size = $bindable() }: { prototype: Prototype; size: Size } = $props();
</script>

<section aria-label="Prototype">
	<div class="tools">
		<SizePicker bind:size />
	</div>
	{#key prototype.id}
		<Stage {prototype} {size} />
	{/key}
</section>

<style>
	section {
		container-type: inline-size;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		min-width: 0;
		height: 100%;
	}

	/* The sizes keep the middle, with room for tools on either side. */
	.tools {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		min-height: 46px;
		padding: 4px 8px;
		border-bottom: 1px solid var(--line);
	}

	.tools > :global(fieldset) {
		grid-column: 2;
	}
</style>
