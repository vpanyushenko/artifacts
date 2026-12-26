<script lang="ts">
	import type { Prototype } from '#lib/core/types.ts';
	import Button from '#lib/kit/Button.svelte';
	import Menu from '#lib/kit/Menu.svelte';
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
	label={older ? `version ${older}, an older one` : `version ${newest}`}
	{items}
	{off}
	onopen={() => {
		now = Date.now();
	}}
	onpick={(id) => onversion(Number(id) === newest ? undefined : Number(id))}
	bind:this={menu}
/>
{#if older}
	<Button
		label="Back to version {newest}"
		theme="outline"
		{off}
		placement="bottom"
		class="ml-1 bg-background-100"
		onclick={() => {
			onversion();
			// This button goes, and would take the focus with it.
			menu?.focus();
		}}
	/>
{/if}
