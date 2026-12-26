<script lang="ts">
	import type { Trouble } from '../core/types.ts';
	import RoundButton from './RoundButton.svelte';

	/** Why nothing came of what was sent, where there's no chat to say so. */
	const { trouble, onclose }: { trouble: Trouble; onclose: () => void } = $props();
</script>

<div role="status">
	<p>
		<strong>Nothing came of that.</strong> {trouble.says}
		{#if trouble.command}
			Run <code>{trouble.command}</code> in Terminal on the Mac.
		{/if}
		Then send your comments again.
	</p>
	<RoundButton icon="cancel" label="Close" onclick={onclose} />
</div>

<style>
	div {
		position: absolute;
		z-index: 4;
		inset: 6px 8px auto;
		display: flex;
		align-items: start;
		gap: 4px;
		width: fit-content;
		max-width: 420px;
		margin-inline: auto;
		padding: 6px 6px 6px 12px;
		border: 1px solid var(--line-strong);
		border-radius: 12px;
		background: var(--background);
		box-shadow: 0 8px 28px rgb(0 0 0 / 20%);
		font-size: 0.8125rem;
	}

	p {
		margin: 4px 0;
		overflow-wrap: anywhere;
	}

	strong {
		font-weight: 600;
	}

	code {
		padding: 1px 4px;
		border-radius: 4px;
		background: var(--surface);
		font-size: 0.75rem;
		user-select: all;
	}
</style>
