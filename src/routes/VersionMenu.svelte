<script lang="ts">
	import type { Prototype } from '#lib/core/types.ts';
	import Menu from '#lib/Menu.svelte';
	import { versionItems } from './versions.ts';

	type Props = {
		/** Oldest first, and never empty. */
		versions: Prototype['versions'];
		/** The older one that shows, when it isn't the newest. */
		older?: number;
		/** Why another one can't be opened now. */
		off?: string;
		/** Called with the older one picked, or nothing for the newest. */
		onversion: (number?: number) => void;
	};
	const { versions, older, off, onversion }: Props = $props();

	const newest = $derived(versions.at(-1)?.number);
	// It says how long ago as it opens.
	let now = $state(Date.now());
	const items = $derived(versionItems(versions, older, now));
	let menu = $state<ReturnType<typeof Menu>>();
</script>

<Menu
	name="Version"
	{items}
	{off}
	onopen={() => {
		now = Date.now();
	}}
	onpick={(id) => onversion(Number(id) === newest ? undefined : Number(id))}
	bind:this={menu}
>
	{#if older}
		<span class="older">version {older}, an older one</span>
	{:else}
		version {newest}
	{/if}
</Menu>
{#if older}
	<button
		type="button"
		disabled={Boolean(off)}
		title={off}
		onclick={() => {
			onversion();
			// This button goes, and would take the focus with it.
			menu?.focus();
		}}
	>
		Back to version {newest}
	</button>
{/if}

<style>
	.older {
		color: var(--text);
	}

	button {
		flex: none;
		height: 26px;
		margin-left: 4px;
		padding: 0 10px;
		border: 1px solid var(--line-strong);
		border-radius: 6px;
		background: var(--background);
		color: var(--text);
		font: inherit;
	}

	button:hover {
		border-color: var(--muted);
	}

	button:disabled {
		border-color: var(--line-strong);
		color: var(--muted);
	}

	button:focus-visible {
		outline-offset: 0;
	}

	@media (pointer: coarse) {
		button {
			height: 44px;
		}
	}
</style>
