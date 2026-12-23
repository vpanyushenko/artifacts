<script lang="ts">
	import type { Snippet } from 'svelte';

	const { title, children }: { title: string; children: Snippet } = $props();
</script>

<section>
	<h1>{title}</h1>
	<p>{@render children()}</p>
</section>

<style>
	section {
		place-self: center;
		max-width: 28rem;
		text-align: center;
	}

	h1 {
		margin: 0;
		font-size: 1.25rem;
		font-weight: 600;
		text-wrap: balance;
	}

	p {
		margin: 0.5rem 0 0;
		color: var(--muted);
		text-wrap: balance;
	}
</style>
