<script lang="ts">
	import Icon from './Icon.svelte';
	import type { Look } from './look.ts';

	type Props = {
		/** None for one still being written. */
		number?: number;
		look?: Look;
		/** Its part isn't on the page that shows. */
		gone?: boolean;
	};
	const { number, look, gone = false }: Props = $props();
</script>

<!-- A comment's number in a list, which turns as its pin on the prototype does. -->
<span class={[look, { gone, unsent: !number }]} aria-hidden="true">
	{#if look === 'done'}
		<Icon name="save" />
	{:else if look === 'undone'}
		!
	{:else if number}
		{number}
	{:else}
		<Icon name="draw" />
	{/if}
</span>

<style>
	span {
		display: grid;
		flex: none;
		place-items: center;
		width: 20px;
		height: 20px;
		margin-top: 1px;
		border-radius: 50%;
		background: var(--mark);
		color: #fff;
		font-size: 0.6875rem;
		font-weight: 600;
		line-height: 1;
	}

	span > :global(svg) {
		width: 12px;
		height: 12px;
	}

	.done {
		background: var(--done);
	}

	.undone {
		background: var(--undone);
	}

	.sent,
	.gone:not(.done, .undone) {
		background: none;
		box-shadow: inset 0 0 0 1.5px var(--muted);
		color: var(--muted);
	}

	.unsent {
		background: none;
		box-shadow: inset 0 0 0 1.5px var(--focus);
		color: var(--focus);
	}

	.unsent > :global(svg) {
		width: 11px;
		height: 11px;
	}
</style>
