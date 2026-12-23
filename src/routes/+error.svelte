<script lang="ts">
	import Notice from '#lib/Notice.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const title = $derived(page.status === 404 ? "There's no page here" : 'Something went wrong');
</script>

<svelte:head>
	<title>{title} · artifacts</title>
</svelte:head>

<Notice {title}>
	{#if page.status === 404}
		Check the address, or go to <a href={resolve('/')}>your prototypes</a>.
	{:else}
		Reload the page to try again.
	{/if}
</Notice>

<style>
	a {
		color: var(--text);
	}
</style>
