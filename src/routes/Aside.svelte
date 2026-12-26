<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from '#lib/kit/Button.svelte';

	/** What there is to say of a turn itself, and `does`, what can be done about it. */
	type Props = {
		does?: Record<string, () => void>;
		/** On the person's side of the chat. */
		end?: boolean;
		children: Snippet;
	};
	const { does = {}, end = false, children }: Props = $props();
</script>

<div class={['flex flex-wrap items-center gap-x-3 gap-y-1.5', { 'justify-end': end }]}>
	<p class="wrap-anywhere text-gray-900">{@render children()}</p>
	{#each Object.entries(does) as [label, act] (label)}
		<Button {label} theme="outline" onclick={act} />
	{/each}
</div>
