<script lang="ts">
	import type { Snippet } from 'svelte';
	import { PageMessage } from 'tglow-ui';

	const { title, children }: { title: string; children: Snippet } = $props();
</script>

<PageMessage {title} class="min-h-0 place-self-center p-0 [&_h1]:text-balance">
	<p class="max-w-md text-base text-balance text-gray-900">{@render children()}</p>
</PageMessage>
